import type { Request, Response } from 'express';
import type { Portfolio, Position, TradePage, TradeRecord } from '@wolfie-lists/shared';
import { HttpError } from '../middleware/errorHandlers';
import { query, withTransaction } from '../db';

export type Run = (sql: string, params: unknown[]) => Promise<any[]>;
export const runOutside: Run = (sql, params) => query<any>(sql, params);

export function requireUser(req: Request): string {
    if (req.userId === undefined) throw new HttpError(401, 'You need to log in.');
    return req.userId;
}

const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));

interface PositionRow {
    symbol: string;
    name: string;
    shares: number;
    avg_cost: string;
    price: string | null;
    day_change_pct: string | null;
    value: string | null;
    gain_pct: string | null;
    holdings_value: string;
}

export async function buildPortfolio(run: Run, userId: string): Promise<Portfolio> {
    const [user] = await run('SELECT cash FROM users WHERE id = $1', [userId]);
    const rows: PositionRow[] = await run(
        `SELECT p.symbol, s.stock_name AS name, p.shares, p.avg_cost,
                t.stock_close AS price, t.day_change_pct,
                p.shares * t.stock_close AS value,
                CASE WHEN t.stock_close IS NOT NULL AND p.avg_cost > 0 THEN t.stock_close / p.avg_cost - 1 END AS gain_pct,
                COALESCE(sum(p.shares * t.stock_close) OVER (), 0) AS holdings_value
        FROM positions p
        JOIN stocks s ON s.symbol = p.symbol
        LEFT JOIN stats t ON t.symbol = p.symbol
        WHERE p.owner_id = $1
        ORDER BY value DESC NULLS LAST, p.symbol`, [userId]);
    const [latest] = await run('SELECT max(recent_date)::text AS "asOf" FROM stats', []);
    const cash = Number(user.cash);
    const holdingsValue = rows.length === 0 ? 0 : Number(rows[0].holdings_value);
    const equity = cash + holdingsValue;

    const positions: Position[] = rows.map(row => ({
        symbol: row.symbol,
        name: row.name,
        shares: row.shares,
        avgCost: Number(row.avg_cost),
        price: toNumber(row.price),
        dayChangePct: toNumber(row.day_change_pct),
        value: toNumber(row.value),
        gainPct: toNumber(row.gain_pct)
    }));

    return {
        asOf: latest?.asOf ?? null,
        startingCash: 100000,
        cash,
        holdingsValue,
        equity,
        totalReturn: equity / 100000 - 1,
        positions
    };
}

export interface TradeRow {
    id: string;
    executed_at: Date;
    price_date: string;
    side: 'buy' | 'sell';
    symbol: string;
    shares: number;
    price: string;
    total: string;
}

export function toTradeRecord(row: TradeRow): TradeRecord {
    return {
        id: row.id,
        executedAt: row.executed_at.toISOString(),
        priceDate: row.price_date,
        side: row.side,
        symbol: row.symbol,
        shares: row.shares,
        price: Number(row.price),
        total: Number(row.total)
    };
}

export async function getPortfolio(req: Request, res: Response<Portfolio>) {
    res.json(await buildPortfolio(runOutside, requireUser(req)));
}

export async function listMyTrades(req: Request, res: Response<TradePage>) {
    const userId = requireUser(req);
    const requested = Number(req.query.page ?? 1);
    const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
    const [count] = await query<{ total: number }>('SELECT count(*)::int AS total FROM trade_history WHERE owner_id = $1', [userId]);
    const rows = await query<TradeRow>(
        `SELECT id, executed_at, price_date::text AS price_date, side, symbol, shares, price, shares * price AS total
        FROM trade_history
        WHERE owner_id = $1
        ORDER BY executed_at DESC, id
        LIMIT ${10} OFFSET ${(page - 1) * 10}`, [userId]);

    res.json({ items: rows.map(toTradeRecord), total: count.total, page, pageSize: 10 });
}

export async function resetPortfolio(req: Request, res: Response<Portfolio>) {
    const userId = requireUser(req);
    const portfolio = await withTransaction(async client => {
        const run: Run = async (sql, params) => (await client.query(sql, params)).rows;
        await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
        await client.query('DELETE FROM trade_history WHERE owner_id = $1', [userId]);
        await client.query('DELETE FROM positions WHERE owner_id = $1', [userId]);
        await client.query('UPDATE users SET cash = $2 WHERE id = $1', [userId, 100000]);
        return buildPortfolio(run, userId);
    });
    res.json(portfolio);
}