import type { Request, Response } from 'express';
import type { TradeResult } from '@wolfie-lists/shared';
import { HttpError } from '../middleware/errorHandlers';
import { withTransaction } from '../db';
import { buildPortfolio, requireUser, toTradeRecord, type Run, type TradeRow } from './portfolioController';

function refuse(field: string, message: string): HttpError {
    return new HttpError(400, message, { [field]: message });
}

const dollars = (value: string | number) => Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export async function placeTrade(req: Request, res: Response<TradeResult>) {
    const userId = requireUser(req);
    const body = (req.body ?? {}) as Record<string, unknown>;

    const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
    if (symbol === '') throw refuse('symbol', 'Choose a stock.');
    if (body.side !== 'buy' && body.side !== 'sell') throw refuse('side', 'Choose Buy or Sell.');
    const side = body.side;
    const shares = body.shares;
    if (typeof shares !== 'number' || !Number.isInteger(shares) || shares < 1 || shares > 1000000000) {
        throw refuse('shares', 'Enter a whole number of shares, more than 0.');
    }

    const result = await withTransaction(async client => {
        const run: Run = async (sql, params) => (await client.query(sql, params)).rows;
        const [user] = await run('SELECT cash FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (user === undefined) throw new HttpError(401, 'You need to log in.');

        const [stock] = await run(
            `SELECT round(t.stock_close, 4) AS price, t.recent_date::text AS date
            FROM stocks s LEFT JOIN stats t ON t.symbol = s.symbol AND t.stock_close > 0
            WHERE s.symbol = $1`, [symbol]);
        if (stock === undefined) throw new HttpError(404, `There is no stock ${symbol}.`);
        if (stock.price === null) throw refuse('symbol', `${symbol} has no price yet, so it cannot be traded.`);

        const [{ cost }] = await run('SELECT $1::int * $2::numeric AS cost', [shares, stock.price]);
        if (side === 'buy') {
            const [{ affordable }] = await run('SELECT $1::numeric >= $2::numeric AS affordable', [user.cash, cost]);
            if (!affordable) {
                throw refuse('shares', `${shares} shares cost ${dollars(cost)}, but you have only ${dollars(user.cash)}.`);
            }
            await run('UPDATE users SET cash = cash - $2 WHERE id = $1', [userId, cost]);
            await run(
                `INSERT INTO positions (owner_id, symbol, shares, avg_cost) VALUES ($1, $2, $3, $4)
                ON CONFLICT (owner_id, symbol) DO UPDATE SET
                avg_cost = (positions.shares * positions.avg_cost + EXCLUDED.shares * EXCLUDED.avg_cost) / (positions.shares + EXCLUDED.shares),
                shares = positions.shares + EXCLUDED.shares`,
                [userId, symbol, shares, stock.price]);
        } else {
            const [held] = await run('SELECT shares FROM positions WHERE owner_id = $1 AND symbol = $2 FOR UPDATE', [userId, symbol]);
            const owned: number = held?.shares ?? 0;
            if (shares > owned) {
                throw refuse('shares', owned === 0 ? `You do not hold any ${symbol}.` : `You hold only ${owned} shares of ${symbol}.`);
            }
            await run('UPDATE users SET cash = cash + $2 WHERE id = $1', [userId, cost]);
            if (shares === owned) {
                await run('DELETE FROM positions WHERE owner_id = $1 AND symbol = $2', [userId, symbol]);
            } else {
                await run('UPDATE positions SET shares = shares - $3 WHERE owner_id = $1 AND symbol = $2', [userId, symbol, shares]);
            }
        }

        const [trade] = await run(
            `INSERT INTO trade_history (owner_id, side, symbol, shares, price, price_date)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, executed_at, price_date::text AS price_date, side, symbol, shares, price, shares * price AS total`,
            [userId, side, symbol, shares, stock.price, stock.date]) as TradeRow[];

        return { trade: toTradeRecord(trade), portfolio: await buildPortfolio(run, userId) };
    });

    res.status(201).json(result);
}