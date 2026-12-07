import type { Request, Response, NextFunction } from 'express';
import { INVESTOR_SORTS, type InvestorProfile, type InvestorSearchResult } from '@wolfie-lists/shared';
import { query } from '../db';
import { isUuid } from '../rules';

const toNumber = (value: string | null | undefined) => (value === null || value === undefined ? null : Number(value));

const avatarUrl = (id: string, updatedAt: Date | string | null) => updatedAt === null ? null : `/api/users/${id}/avatar?v=${new Date(updatedAt).getTime()}`;

const RANKED = `
    WITH eq AS (
        SELECT u.id, u.username, u.is_public, u.avatar_updated_at, u.cash + COALESCE(SUM(p.shares * t.stock_close), 0) AS equity
        FROM users u
        LEFT JOIN positions p ON p.owner_id = u.id
        LEFT JOIN stats t ON t.symbol = p.symbol
        GROUP BY u.id),
    ranked AS (
        SELECT eq.*, (RANK() OVER (ORDER BY is_public DESC, equity DESC))::int AS rank,
            (SELECT count(*)::int FROM recommendation_lists l
            WHERE l.owner_id = eq.id AND l.published_at IS NOT NULL) AS published_lists
        FROM eq)`;

const SORT_SQL: Record<(typeof INVESTOR_SORTS)[number], string> = {
    return_desc: 'is_public DESC, equity DESC, username ASC',
    return_asc: 'is_public DESC, equity ASC, username ASC',
    lists_desc: 'published_lists DESC, username ASC',
    lists_asc: 'published_lists ASC, username ASC',
    name_asc: 'username ASC, id ASC',
    name_desc: 'username DESC, id ASC'
};

interface Row {
    id: string;
    username: string;
    is_public: boolean;
    avatar_updated_at: Date | null;
    equity: string;
    rank: number;
    published_lists: number;
    total?: number;
}

const visible = (r: Row, viewerId: string | null) => r.is_public || r.id === viewerId;
const totalReturn = (r: Row, viewerId: string | null) => (visible(r, viewerId) ? Number(r.equity) / 100000 - 1 : null);

export async function searchInvestors(req: Request, res: Response, next: NextFunction) {
    try {
        const viewerId = req.userId ?? null;
        const q = typeof req.query.query === 'string' ? req.query.query.trim().slice(0, 50) : '';
        const sort = typeof req.query.sort === 'string' && req.query.sort !== '' ? req.query.sort : 'return_desc';

        if (!(INVESTOR_SORTS as readonly string[]).includes(sort)) {
            res.status(400).json({ error: 'Unknown sort.' });
            return;
        }

        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize)) || 25));
        const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;

        const rows = await query<Row>(
            `${RANKED}
            SELECT id, username, is_public, avatar_updated_at, equity, rank, published_lists, (count(*) OVER ())::int AS total
            FROM ranked WHERE username ILIKE $1
            ORDER BY ${SORT_SQL[sort as keyof typeof SORT_SQL]}
            LIMIT $2 OFFSET $3`,
            [pattern, pageSize, (page - 1) * pageSize]
        );

        let viewerRank: number | null = null;

        if (viewerId !== null) {
            const [mine] = await query<{ rank: number }>(`${RANKED} SELECT rank FROM ranked WHERE id = $1`, [viewerId]);
            viewerRank = mine?.rank ?? null;
        }

        const body: InvestorSearchResult = {
            total: rows[0]?.total ?? 0,
            page,
            pageSize,
            viewerRank,
            items: rows.map((r) => ({
                id: r.id,
                userName: r.username,
                avatarUrl: avatarUrl(r.id, r.avatar_updated_at),
                rank: r.rank,
                totalReturn: totalReturn(r, viewerId),
                publishedLists: r.published_lists
            }))
        };
        res.json(body);
    } catch (error) {
        next(error);
    }
}

export async function getInvestor(req: Request, res: Response, next: NextFunction) {
    try {
        const viewerId = req.userId ?? null;
        const id = String(req.params.userId);
        const [r] = isUuid(id) ? await query<Row>(`${RANKED} SELECT * FROM ranked WHERE id = $1`, [id]) : [];

        if (!r) {
            res.status(404).json({ error: 'There is no such investor.' });
            return;
        }

        let holdings: InvestorProfile['holdings'] = null;

        if (visible(r, viewerId)) {
            const rows = await query<{
                symbol: string; stock_name: string; shares: number; avg_cost: string;
                stock_close: string | null; day_change_pct: string | null;
            }>(
                `SELECT p.symbol, s.stock_name, p.shares, p.avg_cost, t.stock_close, t.day_change_pct
                FROM positions p JOIN stocks s ON s.symbol = p.symbol LEFT JOIN stats t ON t.symbol = p.symbol
                WHERE p.owner_id = $1
                ORDER BY p.shares * COALESCE(t.stock_close, 0) DESC, p.symbol`,
                [id]
            );

            holdings = rows.map((h) => {
                const price = toNumber(h.stock_close);
                const avgCost = Number(h.avg_cost);

                return {
                    symbol: h.symbol,
                    name: h.stock_name,
                    shares: h.shares,
                    avgCost,
                    price,
                    dayChangePct: toNumber(h.day_change_pct),
                    value: price === null ? null : h.shares * price,
                    gainPct: price === null ? null : price / avgCost - 1
                };
            });
        }

        const body: InvestorProfile = {
            id: r.id,
            userName: r.username,
            avatarUrl: avatarUrl(r.id, r.avatar_updated_at),
            rank: r.rank,
            isPrivate: !r.is_public,
            totalReturn: totalReturn(r, viewerId),
            equity: visible(r, viewerId) ? Number(r.equity) : null,
            holdings,
            publishedLists: r.published_lists
        };
        res.json(body);
    } catch (error) {
        next(error);
    }
}