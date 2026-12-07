import type { Request, Response } from 'express';
import { toTrendingJSON, type TrendingRowQ } from '../dto/trendingDTO';
import { query } from '../db';

export async function getTrending(_req: Request, res: Response) {
    const rows = await query<TrendingRowQ>(
        `WITH opinions AS (
            SELECT DISTINCT ON (l.owner_id, i.stock) i.stock, i.rating
            FROM recommendation_items i
            JOIN recommendation_lists l ON l.id = i.list_id
            WHERE l.published_at IS NOT NULL
            ORDER BY l.owner_id, i.stock, l.published_at DESC, l.id
        )
        SELECT o.stock AS symbol,
                sum(o.rating)::int AS score,
                count(*)::int AS investors,
                count(*) FILTER (WHERE o.rating > 0)::int AS bullish,
                count(*) FILTER (WHERE o.rating < 0)::int AS bearish,
                s.stock_close AS price,
                s.day_change_pct AS "dayChangePct"
            FROM opinions o
            LEFT JOIN stats s ON s.symbol = o.stock
            GROUP BY o.stock, s.stock_close, s.day_change_pct
            ORDER BY score DESC, o.stock
            LIMIT $1`, [25]);

    const [latest] = await query<{ asOf: string | null }>(`SELECT max(recent_date)::text AS "asOf" FROM stats`);

    res.json(toTrendingJSON(rows, latest?.asOf ?? null));
}