import type { Request, Response } from 'express';
import type { LikeState } from '@wolfie-lists/shared';
import { query, withTransaction } from '../db';
import { HttpError } from '../middleware/errorHandlers';
import { isUuid } from '../rules';

const NO_SUCH_LIST = 'There is no list with that id.';

function requireUser(req: Request): string {
    if (!req.userId) throw new HttpError(401, 'Log in first.');
    return req.userId;
}

function listIdOf(req: Request): string {
    const id = String(req.params.id ?? '');
    if (!isUuid(id)) throw new HttpError(404, NO_SUCH_LIST);
    return id;
}

async function requirePublished(id: string): Promise<void> {
    const [list] = await query<{ published_at: Date | null }>('SELECT published_at FROM recommendation_lists WHERE id = $1', [id]);
    if (list === undefined || list.published_at === null) throw new HttpError(404, NO_SUCH_LIST);
}

async function likeState(id: string, userId: string): Promise<LikeState> {
    const [row] = await query<{ liked: boolean; likeCount: number }>(
        `SELECT EXISTS (SELECT 1 FROM list_likes WHERE list_id = $1 AND owner_id = $2) AS liked,
        (SELECT count(*) FROM list_likes WHERE list_id = $1)::int AS "likeCount"`,
        [id, userId]
    );
    return { liked: row.liked, likeCount: row.likeCount };
}

export async function likeRecommendationList(req: Request, res: Response<LikeState>) {
    const userId = requireUser(req);
    const id = listIdOf(req);
    await requirePublished(id);

    await query(
        `INSERT INTO list_likes (list_id, owner_id, created_at) VALUES ($1, $2, now())
         ON CONFLICT (list_id, owner_id) DO NOTHING`,
        [id, userId]
    );
    res.json(await likeState(id, userId));
}

export async function unlikeRecommendationList(req: Request, res: Response<LikeState>) {
    const userId = requireUser(req);
    const id = listIdOf(req);
    await requirePublished(id);

    await query('DELETE FROM list_likes WHERE list_id = $1 AND owner_id = $2', [id, userId]);
    res.json(await likeState(id, userId));
}

export async function deleteRecommendationList(req: Request, res: Response) {
    const userId = requireUser(req);
    const id = listIdOf(req);

    await withTransaction(async (client) => {
        const found = await client.query('SELECT owner_id, published_at FROM recommendation_lists WHERE id = $1 FOR UPDATE', [id]);
        const list = found.rows[0] as { owner_id: string; published_at: Date | null } | undefined;

        if (list === undefined) throw new HttpError(404, NO_SUCH_LIST);
        const isOwner = list.owner_id === userId;
        if (!isOwner && list.published_at === null) throw new HttpError(404, NO_SUCH_LIST);
        if (!isOwner) throw new HttpError(403, 'You can only delete your own lists.');

        await client.query('DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE recommendation_list = $1)', [id]);
        await client.query('DELETE FROM comments WHERE recommendation_list = $1', [id]);
        await client.query('DELETE FROM list_likes WHERE list_id = $1', [id]);
        await client.query('DELETE FROM recommendation_items WHERE list_id = $1', [id]);
        await client.query('DELETE FROM recommendation_lists WHERE id = $1', [id]);
    });

    res.status(204).end();
}

export async function duplicateRecommendationList(req: Request, res: Response) {
    const userId = requireUser(req);
    const id = listIdOf(req);

    const newListId = await withTransaction(async (client) => {
        const found = await client.query(
            `SELECT owner_id, published_at, description
             FROM recommendation_lists
             WHERE id = $1
             FOR SHARE`,
            [id]
        );

        const original = found.rows[0] as {
            owner_id: string;
            published_at: Date | null;
            description: string;
        } | undefined;

        if (original === undefined) {
            throw new HttpError(404, NO_SUCH_LIST);
        }

        if (original.published_at === null && original.owner_id !== userId) {
            throw new HttpError(404, NO_SUCH_LIST);
        }

        const inserted = await client.query<{ id: string }>(
            `INSERT INTO recommendation_lists (owner_id, description)
             VALUES ($1, $2)
             RETURNING id`,
            [userId, original.description]
        );

        const newId = inserted.rows[0].id;

        await client.query(
            `INSERT INTO recommendation_items (list_id, stock, rating, target_price, note, position)
            SELECT $1, stock, rating, target_price, note, position
            FROM recommendation_items
            WHERE list_id = $2`,
            [newId, id]
        );

        return newId;
    });

    res.status(201).json({ id: newListId });
}