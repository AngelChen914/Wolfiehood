import type { Request, Response, NextFunction } from 'express';
import type { IndexCode, MarketOverview, MoverRow } from '@wolfie-lists/shared';
import { query } from '../db';

const INDEXES: [IndexCode, string][] = [['SP500', 'S&P 500'], ['DOW30', 'Dow 30'], ['NASDAQ', 'NASDAQ']];
const toNumber = (value: string | null | undefined) => (value === null || value === undefined ? null : Number(value));

interface queryRes {
    symbol: string;
    stock_name: string;
    stock_close: string | null;
    day_change_pct: string | null;
}

const mapRow = (row: queryRes): MoverRow => ({
    symbol: row.symbol,
    name: row.stock_name,
    price: toNumber(row.stock_close),
    dayChangePct: toNumber(row.day_change_pct)
});

function topFive(where: string, order: string) {
    return query<queryRes>(
        `SELECT s.symbol, s.stock_name, t.stock_close, t.day_change_pct
        FROM stocks s JOIN stats t ON t.symbol = s.symbol
        WHERE ${where}
        ORDER BY ${order}, s.symbol
        LIMIT 5`
    );
}

export async function getOverview(_req: Request, res: Response, next: NextFunction) {
    try {
        const [{ as_of }] = await query<{ as_of: string | null }>('SELECT max(recent_date)::text AS as_of FROM stats');

        if (as_of === null) {
            const empty: MarketOverview = {
                asOf: null,
                indexes: INDEXES.map(([code, name]) => ({ code, name, dayChangePct: null, up: 0, down: 0, members: 0 })),
                sectors: [], gainers: [], losers: [], mostActive: []
            };
            res.json(empty);
            return;
        }

        const [indexRows, sectorRows, gainers, losers, active] = await Promise.all([
            query<{ code: IndexCode; day: string | null; up: number; down: number; members: number }>(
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
            query<{ sector: string; members: number; day: string | null }>(
                `SELECT s.sector, count(*)::int AS members, avg(t.day_change_pct) AS day
                FROM stocks s JOIN stats t ON t.symbol = s.symbol
                WHERE s.sp500 AND s.sector IS NOT NULL AND t.day_change_pct IS NOT NULL
                GROUP BY s.sector
                ORDER BY avg(t.day_change_pct) DESC, s.sector`),
            topFive('s.sp500 AND t.day_change_pct IS NOT NULL', 't.day_change_pct DESC'),
            topFive('s.sp500 AND t.day_change_pct IS NOT NULL', 't.day_change_pct ASC'),
            topFive(`s.stock_type = 'stock' AND t.stock_volume IS NOT NULL`, 't.stock_volume DESC')
        ]);

        const body: MarketOverview = {
            asOf: as_of,
            indexes: INDEXES.map(([code, name]) => {
                const row = indexRows.find((r) => r.code === code);
                return { code, name, dayChangePct: toNumber(row?.day), up: row?.up ?? 0, down: row?.down ?? 0, members: row?.members ?? 0 };
            }),
            sectors: sectorRows.map((r) => ({ sector: r.sector, members: r.members, dayChangePct: toNumber(r.day) })),
            gainers: gainers.map(mapRow),
            losers: losers.map(mapRow),
            mostActive: active.map(mapRow)
        };
        res.json(body);
    } catch (error) {
        next(error);
    }
}

