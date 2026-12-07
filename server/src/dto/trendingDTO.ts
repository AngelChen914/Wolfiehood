import type { TrendingResponse } from '@wolfie-lists/shared';

export interface TrendingRowQ {
    symbol: string;
    score: number;
    investors: number;
    bullish: number;
    bearish: number;
    price: string | null;
    dayChangePct: string | null;
}

export function toTrendingJSON(rows: TrendingRowQ[], asOf: string | null): TrendingResponse {
    return {
        asOf,
        items: rows.map((row, index) => ({
            rank: index + 1,
            symbol: row.symbol,
            score: row.score,
            investors: row.investors,
            bullish: row.bullish,
            bearish: row.bearish,
            price: row.price === null ? null : Number(row.price),
            dayChangePct: row.dayChangePct === null ? null : Number(row.dayChangePct)
        }))
    };
}