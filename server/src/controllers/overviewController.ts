import type { Request, Response } from 'express';
import type { MarketOverview } from '@wolfie-lists/shared';
import { query } from '../db';
import { toEmptyOverviewJSON, toOverviewJSON, type IndexRowQ, type MoverRowQ, type SectorRowQ } from '../dto/overviewDTO';

function topFive(where: string, order: string) {
    return query<MoverRowQ>(
        `SELECT s.symbol, s.stock_name, t.stock_close, t.day_change_pct
        FROM stocks s JOIN stats t ON t.symbol = s.symbol
        WHERE ${where}
        ORDER BY ${order}, s.symbol
        LIMIT 5`
    );
}

export async function getOverview(_req: Request, res: Response<MarketOverview>) {
    const [{ as_of }] = await query<{ as_of: string | null }>('SELECT max(recent_date)::text AS as_of FROM stats');

    if (as_of === null) {
        res.json(toEmptyOverviewJSON());
        return;
    }

    const [indexRows, sectorRows, gainers, losers, active] = await Promise.all([
        query<IndexRowQ>(
            `SELECT x.code, avg(t.day_change_pct) AS day, 
                (count(*) FILTER (WHERE t.day_change_pct > 0))::int AS up,
                (count(*) FILTER (WHERE t.day_change_pct < 0))::int AS down,
                count(*)::int AS members
            FROM (VALUES ('SP500'), ('DOW30'), ('NASDAQ')) AS x(code)
            JOIN stocks s ON (x.code = 'SP500' AND s.sp500)
                OR (x.code = 'DOW30' AND s.dow30)
                OR (x.code = 'NASDAQ' AND s.nasdaq)
            JOIN stats t ON t.symbol = s.symbol AND t.day_change_pct IS NOT NULL
            GROUP BY x.code`),
        query<SectorRowQ>(
            `SELECT s.sector, count(*)::int AS members, avg(t.day_change_pct) AS day
            FROM stocks s JOIN stats t ON t.symbol = s.symbol
            WHERE s.sp500 AND s.sector IS NOT NULL AND t.day_change_pct IS NOT NULL
            GROUP BY s.sector
            ORDER BY avg(t.day_change_pct) DESC, s.sector`),
        topFive('s.sp500 AND t.day_change_pct IS NOT NULL', 't.day_change_pct DESC'),
        topFive('s.sp500 AND t.day_change_pct IS NOT NULL', 't.day_change_pct ASC'),
        topFive(`s.stock_type = 'stock' AND t.stock_volume IS NOT NULL`, 't.stock_volume DESC')
    ]);

    res.json(toOverviewJSON(as_of, indexRows, sectorRows, gainers, losers, active));
}

