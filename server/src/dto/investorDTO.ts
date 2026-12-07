import type { Holding, InvestorProfile, InvestorSearchResult } from '@wolfie-lists/shared';
import { avatarUrl } from './userDTO';

export interface InvestorRowQ {
    id: string;
    username: string;
    is_public: boolean;
    avatar_updated_at: Date | null;
    equity: string;
    rank: number;
    published_lists: number;
    total?: number;
}

export interface HoldingRowQ {
    symbol: string;
    stock_name: string;
    shares: number;
    avg_cost: string;
    stock_close: string | null;
    day_change_pct: string | null;
}

const toNumber = (value: string | null) => (value === null ? null : Number(value));

const visibleTo = (row: InvestorRowQ, viewerId: string | null) => row.is_public || row.id === viewerId;
const totalReturn = (row: InvestorRowQ, viewerId: string | null) => visibleTo(row, viewerId) ? Number(row.equity) / 100000 - 1 : null;

export function toInvestorSearchJSON(
    rows: InvestorRowQ[], viewerId: string | null, viewerRank: number | null, page: number, pageSize: number
): InvestorSearchResult {
    return {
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
}

export function toHoldingJSON(row: HoldingRowQ): Holding {
    const price = toNumber(row.stock_close);
    const avgCost = Number(row.avg_cost);
    return {
        symbol: row.symbol,
        name: row.stock_name,
        shares: row.shares,
        avgCost,
        price,
        dayChangePct: toNumber(row.day_change_pct),
        value: price === null ? null : row.shares * price,
        gainPct: price === null ? null : price / avgCost - 1
    };
}

export function toInvestorProfileJSON(row: InvestorRowQ, holdings: HoldingRowQ[] | null, viewerId: string | null): InvestorProfile {
    return {
        id: row.id,
        userName: row.username,
        avatarUrl: avatarUrl(row.id, row.avatar_updated_at),
        rank: row.rank,
        isPrivate: !row.is_public,
        totalReturn: totalReturn(row, viewerId),
        equity: visibleTo(row, viewerId) ? Number(row.equity) : null,
        holdings: holdings === null ? null : holdings.map(toHoldingJSON),
        publishedLists: row.published_lists
    };
}