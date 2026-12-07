import type { Request, Response } from 'express';
import { MAX_LIST_DESCRIPTION, MAX_LIST_ITEMS, MAX_NOTE_LENGTH, RATINGS, RATING_SCORES, type Rating, type RecommendationListDTO } from '@wolfie-lists/shared';
import { withTransaction } from '../db';
import { HttpError } from '../middleware/errorHandlers';
import { loadList } from './recommendationListController';
import { isUuid } from '../rules';

type Client = Parameters<Parameters<typeof withTransaction>[0]>[0];
const NO_SUCH_LIST = 'There is no list with that id.';
const normalize = (symbol: string) => symbol.trim().toUpperCase().replace(/\./g, '-');
const isRating = (value: unknown): value is Rating => typeof value === 'string' && (RATINGS as readonly string[]).includes(value);
const bad = (message: string): never => { throw new HttpError(400, message); };

function requireUser(req: Request): string {
    if (!req.userId) throw new HttpError(401, 'Log in first.');
    return req.userId;
}

async function resolveSymbols(client: Client, symbols: string[]): Promise<Map<string, string>> {
    const { rows } = await client.query(`SELECT symbol FROM stocks WHERE replace(upper(symbol), '.', '-') = ANY($1::text[])`, [symbols.map(normalize)]);
    return new Map((rows as { symbol: string }[]).map((row) => [normalize(row.symbol), row.symbol]));
}

export async function createRecommendationList(req: Request, res: Response<RecommendationListDTO>) {
    const ownerId = requireUser(req);
    const body = (req.body ?? {}) as { symbol?: unknown; rating?: unknown };
    const withStock = body.symbol !== undefined && body.symbol !== null;

    let symbol = '';
    let rating: Rating = 'HOLD';
    if (withStock) {
        if (typeof body.symbol !== 'string' || body.symbol.trim() === '') bad('Enter a stock symbol.');
        if (!isRating(body.rating)) bad('Choose Strong Buy, Buy, Hold, Sell or Strong Sell.');
        symbol = body.symbol as string;
        rating = body.rating as Rating;
    }

    const listId = await withTransaction(async (client) => {
        let stored: string | undefined;
        if (withStock) {
            stored = (await resolveSymbols(client, [symbol])).get(normalize(symbol));
            if (stored === undefined) throw new HttpError(404, 'There is no stock with that symbol.');
        }

        const created = await client.query(`INSERT INTO recommendation_lists (owner_id, description, updated_at) VALUES ($1, '', now()) RETURNING id`, [ownerId]);
        const id = (created.rows[0] as { id: string }).id;

        if (stored !== undefined) {
            await client.query(`INSERT INTO recommendation_items (list_id, stock, rating, position) VALUES ($1, $2, $3, 0)`, [id, stored, RATING_SCORES[rating]]);
        }
        return id;
    });

    res.status(201).json(await loadList(listId, ownerId));
}

interface SaveItem {
    symbol: string;
    rating: Rating;
    targetPrice: number | null;
    note: string | null;
}

interface SaveRequest {
    description: string;
    items: SaveItem[];
    publish: boolean;
}

function parseSaveRequest(raw: unknown): SaveRequest {
    const body = (raw ?? {}) as Record<string, unknown>;

    const description = body.description === undefined ? '' : body.description;
    if (typeof description !== 'string' || description.length > MAX_LIST_DESCRIPTION) {
        bad(`The description can be at most ${MAX_LIST_DESCRIPTION} characters.`);
    }
    if (body.publish !== undefined && typeof body.publish !== 'boolean') bad('Publish must be true or false.');
    if (!Array.isArray(body.items)) bad('The stocks must be a list.');
    if ((body.items as unknown[]).length > MAX_LIST_ITEMS) bad(`A list can hold at most ${MAX_LIST_ITEMS} stocks.`);

    const items: SaveItem[] = [];
    const seen = new Set<string>();
    for (const entry of body.items as unknown[]) {
        const item = (entry ?? {}) as Record<string, unknown>;
        const symbol = typeof item.symbol === 'string' ? normalize(item.symbol) : '';
        if (symbol === '') bad('Every stock needs a symbol.');
        if (seen.has(symbol)) bad(`${symbol} appears more than once. A stock can appear only once.`);
        seen.add(symbol);

        if (!isRating(item.rating)) bad(`${symbol}: choose a rating.`);

        let targetPrice: number | null = null;
        if (item.targetPrice !== undefined && item.targetPrice !== null) {
            if (typeof item.targetPrice !== 'number' || !Number.isFinite(item.targetPrice) || item.targetPrice <= 0) {
                bad(`${symbol}: the target price must be a number above 0.`);
            }
            targetPrice = item.targetPrice as number;
        }

        let note: string | null = null;
        if (item.note !== undefined && item.note !== null) {
            if (typeof item.note !== 'string' || item.note.length > MAX_NOTE_LENGTH) {
                bad(`${symbol}: the note can be at most ${MAX_NOTE_LENGTH} characters.`);
            }
            note = (item.note as string).trim() === '' ? null : (item.note as string).trim();
        }

        items.push({ symbol, rating: item.rating as Rating, targetPrice, note });
    }

    return { description: (description as string).trim(), items, publish: body.publish === true };
}

export async function saveRecommendationList(req: Request, res: Response<RecommendationListDTO>) {
    const userId = requireUser(req);
    const listId = String(req.params.id ?? '');
    if (!isUuid(listId)) throw new HttpError(404, NO_SUCH_LIST);

    const save = parseSaveRequest(req.body);

    await withTransaction(async (client) => {
        const found = await client.query('SELECT owner_id, published_at FROM recommendation_lists WHERE id = $1 FOR UPDATE',[listId]);
        const list = found.rows[0] as { owner_id: string; published_at: Date | null } | undefined;

        if (list === undefined) throw new HttpError(404, NO_SUCH_LIST);
        const isOwner = list.owner_id === userId;
        if (!isOwner && list.published_at === null) throw new HttpError(404, NO_SUCH_LIST);
        if (!isOwner) throw new HttpError(403, 'Only the owner of a list can change it. A published list can never be changed.');
        if (list.published_at !== null) {
            throw new HttpError(409, 'A published list can never be changed. Publish a new list.');
        }
        if (save.publish && save.items.length === 0) {
            throw new HttpError(422, 'A list with no stocks cannot be published.');
        }

        const stored = await resolveSymbols(client, save.items.map((item) => item.symbol));
        const unknown = save.items.filter((item) => !stored.has(item.symbol)).map((item) => item.symbol);
        if (unknown.length > 0) throw new HttpError(400, `There is no such stock: ${unknown.join(', ')}.`);

        await client.query('DELETE FROM recommendation_items WHERE list_id = $1', [listId]);

        if (save.items.length > 0) {
            await client.query(
                `INSERT INTO recommendation_items (list_id, stock, rating, target_price, note, position)
                SELECT $1, t.stock, t.rating, t.target_price, t.note, t.position
                FROM unnest($2::text[], $3::int[], $4::numeric[], $5::text[], $6::int[])
                AS t(stock, rating, target_price, note, position)`,
                [
                    listId,
                    save.items.map((item) => stored.get(item.symbol)),
                    save.items.map((item) => RATING_SCORES[item.rating]),
                    save.items.map((item) => item.targetPrice),
                    save.items.map((item) => item.note),
                    save.items.map((_item, index) => index)
                ]
            );
        }

        await client.query(
            `UPDATE recommendation_lists
            SET description = $2, updated_at = now(),
            published_at = CASE WHEN $3::boolean THEN now() ELSE NULL END
            WHERE id = $1`,
            [listId, save.description, save.publish]
        );
    });

    res.json(await loadList(listId, userId));
}

export async function addRecommendationListItem(req: Request, res: Response<RecommendationListDTO>) {
    const userId = requireUser(req);
    const listId = String(req.params.id ?? '');

    if (!isUuid(listId)) throw new HttpError(404, NO_SUCH_LIST);

    const body = (req.body ?? {}) as { symbol?: unknown; rating?: unknown };

    if (typeof body.symbol !== 'string' || body.symbol.trim() === '') {
        bad('Enter a stock symbol.');
    }

    if (!isRating(body.rating)) {
        bad('Choose Strong Buy, Buy, Hold, Sell or Strong Sell.');
    }

    const symbol = normalize(body.symbol as string);
    const rating = body.rating as Rating;

    await withTransaction(async (client) => {
        const found = await client.query(
            `SELECT owner_id, published_at
            FROM recommendation_lists
            WHERE id = $1
            FOR UPDATE`,
            [listId]
        );

        const list = found.rows[0] as {
            owner_id: string;
            published_at: Date | null;
        } | undefined;

        if (list === undefined || list.owner_id !== userId) {
            throw new HttpError(404, NO_SUCH_LIST);
        }

        if (list.published_at !== null) {
            throw new HttpError(409, 'Published lists cannot be changed.');
        }

        const stored = (await resolveSymbols(client, [symbol])).get(symbol);

        if (stored === undefined) {
            throw new HttpError(404, 'There is no stock with that symbol.');
        }

        const existing = await client.query(
            `SELECT 1 FROM recommendation_items
             WHERE list_id = $1 AND stock = $2`,
            [listId, stored]
        );

        if ((existing.rowCount ?? 0) > 0) {
            throw new HttpError(409, `${symbol} is already in this list.`);
        }

        await client.query(
            `INSERT INTO recommendation_items (list_id, stock, rating, position)
            VALUES ($1, $2, $3, COALESCE((SELECT MAX(position) + 1
            FROM recommendation_items
            WHERE list_id = $1), 0)
             )`,
            [listId, stored, RATING_SCORES[rating]]
        );

        await client.query(
            `UPDATE recommendation_lists
            SET updated_at = now()
            WHERE id = $1`,
            [listId]
        );
    });

    res.json(await loadList(listId, userId));
}