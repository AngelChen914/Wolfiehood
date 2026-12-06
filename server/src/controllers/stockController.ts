// finds and sort stocks on market page
import type { Request, Response, NextFunction } from 'express';
import { INDEX_CODES, STOCK_SORTS, type IndexCode, type StockPage, type StockSort, type StockDetail, RATINGS, type Rating, ratingFromScore } from '@wolfie-lists/shared';
import { query } from '../db';

const SORT_SQL: Record<StockSort, string> = {
    symbol_asc: 's.symbol ASC',
    symbol_desc: 's.symbol DESC',
    name_asc: 's.stock_name ASC, s.symbol ASC',
    name_desc: 's.stock_name DESC, s.symbol ASC',
    price_desc: 't.stock_close DESC NULLS LAST, s.symbol ASC',
    price_asc: 't.stock_close ASC NULLS LAST, s.symbol ASC',
    change_desc: 't.day_change_pct DESC NULLS LAST, s.symbol ASC',
    change_asc: 't.day_change_pct ASC NULLS LAST, s.symbol ASC',
    volume_desc: 't.stock_volume DESC NULLS LAST, s.symbol ASC',
    volume_asc: 't.stock_volume ASC NULLS LAST, s.symbol ASC'
};

const INDEX_SQL: Record<IndexCode, string> = { SP500: 's.sp500', DOW30: 's.dow30', NASDAQ: 's.nasdaq' };

interface Row {
    symbol: string;
    stock_name: string;
    stock_type: 'stock' | 'etf';
    sector: string | null;
    stock_close: string | null;
    day_change_pct: string | null;
    stock_volume: string | null;
}

const toNumber = (value: string | null) => (value === null ? null : Number(value));

function text(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function money(value: unknown, name: string): number | null {
    const raw = text(value);
    if (raw === '') return null;
    const number = Number(raw);
    if (!Number.isFinite(number) || number < 0) throw new Error(`${name} can't be negative.`);
    return number;
}

export async function searchStocks(req: Request, res: Response, next: NextFunction) {
    try {
        const where: string[] = [];
        const values: unknown[] = [];
        const add = (clause: string, value: unknown) => {
            values.push(value);
            where.push(clause.replace('?', `$${values.length}`));
        };

        const q = text(req.query.query).slice(0, 100);
        if (q !== '') {
            const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
            values.push(pattern);
            where.push(`(s.symbol ILIKE $${values.length} OR s.stock_name ILIKE $${values.length})`);
        }

        const index = text(req.query.index);
        if (index !== '') {
            if (!(INDEX_CODES as readonly string[]).includes(index)) throw new Error('Unknown index.');
            where.push(INDEX_SQL[index as IndexCode]);
        }

        const sector = text(req.query.sector);
        if (sector !== '') add('s.sector = ?', sector);

        const type = text(req.query.type);
        if (type !== '') {
            if (type !== 'stock' && type !== 'etf') throw new Error('Type must be stock or etf.');
            add('s.stock_type = ?', type);
        }

        const minPrice = money(req.query.minPrice, 'The minimum price');
        const maxPrice = money(req.query.maxPrice, 'The maximum price');
        if (minPrice !== null) add('t.stock_close >= ?', minPrice);
        if (maxPrice !== null) add('t.stock_close <= ?', maxPrice);

        const sort = text(req.query.sort) || 'symbol_asc';
        if (!(STOCK_SORTS as readonly string[]).includes(sort)) throw new Error('Unknown sort.');

        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize)) || 25));

        const from = 'FROM stocks s LEFT JOIN stats t ON t.symbol = s.symbol';
        const condition = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

        const [{ total }] = await query<{ total: number }>(`SELECT count(*)::int AS total ${from} ${condition}`, values);
        const rows = await query<Row>(
            `SELECT s.symbol, s.stock_name, s.stock_type, s.sector, t.stock_close, t.day_change_pct, t.stock_volume
            ${from} ${condition}
            ORDER BY ${SORT_SQL[sort as StockSort]}
            LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
            [...values, pageSize, (page - 1) * pageSize]
        );

        const body: StockPage = {
            total, page, pageSize,
            items: rows.map((r) => ({
                symbol: r.symbol,
                name: r.stock_name,
                type: r.stock_type,
                sector: r.sector,
                price: toNumber(r.stock_close),
                dayChangePct: toNumber(r.day_change_pct),
                stockVolume: toNumber(r.stock_volume)
            }))
        };
        res.json(body);
    } catch (error) {
        if (error instanceof Error && (error.message.startsWith('Unknown') || error.message.startsWith('Type must') || error.message.startsWith('The m'))) {
            res.status(400).json({ error: error.message });
            return;
        }
        next(error);
    }
}

export async function listSectors(_req: Request, res: Response, next: NextFunction) {
    try {
        const rows = await query<{ sector: string }>(
            'SELECT DISTINCT sector FROM stocks WHERE sector IS NOT NULL ORDER BY sector'
        );
        res.json(rows.map((r) => r.sector));
    } catch (error) {
        next(error);
    }
}

interface DetailRow {
    symbol: string; stock_name: string; exchange: string; stock_type: 'stock' | 'etf'; sector: string | null;
    sp500: boolean; dow30: boolean; nasdaq: boolean;
    as_of: string | null; stock_close: string | null; prev_close: string | null; day_change_pct: string | null;
    stock_open: string | null; day_high: string | null; day_low: string | null; stock_volume: string | null;
    week_52_high: string | null; week_52_low: string | null; average_volume: string | null;
    market_cap: string | null; pe_ratio: string | null;
    return_1w: string | null; return_1m: string | null; return_3m: string | null;
    return_6m: string | null; return_1y: string | null;
    fiscal_year: number | null; revenue: string | null; net_income: string | null; eps: string | null;
    total_assets: string | null; liabilities: string | null; equity: string | null;
}

export async function getStock(req: Request, res: Response, next: NextFunction) {
    try {
        const wanted = String(req.params.symbol ?? '').trim().toUpperCase().replace(/\./g, '-');

        const [row] = await query<DetailRow>(
            `SELECT s.symbol, s.stock_name, s.exchange, s.stock_type, s.sector, s.sp500, s.dow30, s.nasdaq,
                    t.recent_date::text AS as_of, t.stock_close, t.prev_close, t.day_change_pct,
                    t.stock_open, t.day_high, t.day_low, t.stock_volume, t.week_52_high, t.week_52_low,
                    t.average_volume, t.market_cap, t.pe_ratio,
                    r.return_1w, r.return_1m, r.return_3m, r.return_6m, r.return_1y,
                    f.fiscal_year, f.revenue, f.net_income, f.eps, f.total_assets, f.liabilities, f.equity
            FROM stocks s
            LEFT JOIN stats t ON t.symbol = s.symbol
            LEFT JOIN stock_returns r ON r.symbol = s.symbol
            LEFT JOIN fundamentals f ON f.symbol = s.symbol
            WHERE replace(upper(s.symbol), '.', '-') = $1`,
            [wanted]
        );
        if (!row) {
            res.status(404).json({ error: 'There is no stock with that symbol.' });
            return;
        }

        const opinions = await query<{ rating: number; target_price: string | null }>(
            `SELECT DISTINCT ON (l.owner_id) i.rating, i.target_price
            FROM recommendation_items i
            JOIN recommendation_lists l ON l.id = i.list_id
            WHERE i.stock = $1 AND l.published_at IS NOT NULL
            ORDER BY l.owner_id, l.published_at DESC`,
            [row.symbol]
        );
        const [{ count }] = await query<{ count: number }>(
            'SELECT count(*)::int AS count FROM comments WHERE stock = $1', [row.symbol]
        );

        const counts = Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<Rating, number>;
        const targets: number[] = [];
        for (const opinion of opinions) {
            const rating = ratingFromScore(opinion.rating);
            if (rating) counts[rating]++;
            if (opinion.target_price !== null) targets.push(Number(opinion.target_price));
        }

        const price = toNumber(row.stock_close);
        const previous = toNumber(row.prev_close);

        const body: StockDetail = {
            symbol: row.symbol,
            name: row.stock_name,
            exchange: row.exchange,
            type: row.stock_type,
            sector: row.sector,
            indexes: ([row.sp500 && 'SP500', row.dow30 && 'DOW30', row.nasdaq && 'NASDAQ'] as const).filter((code): code is IndexCode => code !== false),
            asOf: row.as_of,
            price,
            change: price !== null && previous !== null ? price - previous : null,
            dayChangePct: toNumber(row.day_change_pct),
            stats: {
                open: toNumber(row.stock_open), dayHigh: toNumber(row.day_high), dayLow: toNumber(row.day_low),
                volume: toNumber(row.stock_volume), week52High: toNumber(row.week_52_high),
                week52Low: toNumber(row.week_52_low), avgVolume: toNumber(row.average_volume),
                marketCap: toNumber(row.market_cap), peRatio: toNumber(row.pe_ratio)
            },
            returns: {
                w1: toNumber(row.return_1w), m1: toNumber(row.return_1m), m3: toNumber(row.return_3m),
                m6: toNumber(row.return_6m), y1: toNumber(row.return_1y)
            },
            fundamentals: row.fiscal_year === null ? null : {
                fiscalYear: row.fiscal_year,
                revenue: toNumber(row.revenue), netIncome: toNumber(row.net_income), epsDiluted: toNumber(row.eps),
                totalAssets: toNumber(row.total_assets), totalLiabilities: toNumber(row.liabilities),
                equity: toNumber(row.equity)
            },
            ratings: {
                total: opinions.length,
                counts,
                averageTarget: targets.length > 0 ? targets.reduce((a, b) => a + b, 0) / targets.length : null
            },
            commentCount: count
        };
        res.json(body);
    } catch (error) {
        next(error);
    }
}