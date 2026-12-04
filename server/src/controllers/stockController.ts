// finds and sort stocks on market page
import type { Request, Response, NextFunction } from 'express';
import { INDEX_CODES, STOCK_SORTS, type IndexCode, type StockPage, type StockSort } from '@wolfie-lists/shared';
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