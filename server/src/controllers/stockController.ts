// finds and sort stocks on market page
import type { Request, Response, NextFunction } from 'express';
import { query } from '../db';
import { INDEX_CODES, STOCK_SORTS, type IndexCode, type StockSort } from '@wolfie-lists/shared';
import { toStockPageJSON, toStockDetailJSON, type StockRowQ, type StockDetailRowQ, type StockOpinionRow } from '../dto/stockDTO';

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
        const rows = await query<StockRowQ>(
            `SELECT s.symbol, s.stock_name, s.stock_type, s.sector, t.stock_close, t.day_change_pct, t.stock_volume
            ${from} ${condition}
            ORDER BY ${SORT_SQL[sort as StockSort]}
            LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
            [...values, pageSize, (page - 1) * pageSize]
        );

        res.json(toStockPageJSON(rows,total,page,pageSize));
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

export async function getStock(req: Request, res: Response, next: NextFunction) {
    try {
        const wanted = String(req.params.symbol ?? '').trim().toUpperCase().replace(/\./g, '-');

        const [row] = await query<StockDetailRowQ>(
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
        res.json(toStockDetailJSON(row, opinions, count));
    } catch (error) {
        next(error);
    }
}