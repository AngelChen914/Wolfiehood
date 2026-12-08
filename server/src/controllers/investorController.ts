import type { Request, Response } from 'express';
import { INVESTOR_SORTS, type InvestorProfile, type InvestorSearchResult, type InvestorSort} from '@wolfie-lists/shared';
import { query } from '../db';
import { isUuid } from '../rules';
import { HttpError } from '../middleware/errorHandlers';
import { toInvestorProfileJSON, toInvestorSearchJSON, type HoldingRowQ, type InvestorRowQ } from '../dto/investorDTO';

const RANKED = `
    WITH eq AS (
        SELECT u.id, u.username, u.is_public, u.avatar_updated_at, u.cash + COALESCE(SUM(p.shares * t.stock_close), 0) AS equity
        FROM users u
        LEFT JOIN positions p ON p.owner_id = u.id
        LEFT JOIN stats t ON t.symbol = p.symbol
        GROUP BY u.id),
    ranked AS (
        SELECT eq.*, (ROW_NUMBER() OVER (ORDER BY is_public DESC, equity DESC, username ASC, id ASC))::int AS rank,
            (SELECT count(*)::int FROM recommendation_lists l
            WHERE l.owner_id = eq.id AND l.published_at IS NOT NULL) AS published_lists
        FROM eq)`;

const SORT_SQL: Record<InvestorSort, string> = {
    return_desc: 'is_public DESC, equity DESC, username ASC',
    return_asc: 'is_public DESC, equity ASC, username ASC',
    lists_desc: 'published_lists DESC, username ASC',
    lists_asc: 'published_lists ASC, username ASC',
    name_asc: 'username ASC, id ASC',
    name_desc: 'username DESC, id ASC'
};

export async function searchInvestors(req: Request, res: Response<InvestorSearchResult>) {
        const viewerId = req.userId ?? null;
        const q = typeof req.query.query === 'string' ? req.query.query.trim().slice(0, 50) : '';
        const sort = typeof req.query.sort === 'string' && req.query.sort !== '' ? req.query.sort : 'return_desc';

        if (!(INVESTOR_SORTS as readonly string[]).includes(sort)) throw new HttpError(400, 'Unknown sort.');

        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize)) || 25));
        const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;

        const rows = await query<InvestorRowQ>(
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

        res.json(toInvestorSearchJSON(rows, viewerId, viewerRank, page, pageSize));
}

export async function getInvestor(req: Request, res: Response<InvestorProfile>) {
        const viewerId = req.userId ?? null;
        const id = String(req.params.userId);
        const [r] = isUuid(id) ? await query<InvestorRowQ>(`${RANKED} SELECT * FROM ranked WHERE id = $1`, [id]) : [];

        if (!r) throw new HttpError(404, 'There is no such investor.');

        const holdings = r.is_public || r.id === viewerId ? await query<HoldingRowQ>(
                `SELECT p.symbol, s.stock_name, p.shares, p.avg_cost, t.stock_close, t.day_change_pct
                FROM positions p JOIN stocks s ON s.symbol = p.symbol LEFT JOIN stats t ON t.symbol = p.symbol
                WHERE p.owner_id = $1
                ORDER BY p.shares * COALESCE(t.stock_close, 0) DESC, p.symbol`,
                [id]) : null;

        res.json(toInvestorProfileJSON(r, holdings, viewerId));
}