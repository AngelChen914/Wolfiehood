import type { Request, Response } from 'express';
import type { CommentDTO, CommentPage, LikeState, ReplyDTO } from '@wolfie-lists/shared';
import { HttpError } from '../middleware/errorHandlers';
import { avatarUrl } from '../dto/userDTO';
import { query } from '../db';

const NO_SUCH_COMMENT = 'There is no comment with that id.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUser(req: Request): string {
    if (req.userId === undefined) throw new HttpError(401, 'You need to log in.');
    return req.userId;
}

function parseBody(raw: unknown): string {
    const body = typeof raw === 'string' ? raw.trim() : '';
    if (body === '') throw new HttpError(400, 'A comment cannot be blank.', { body: 'A comment cannot be blank.' });
    if (body.length > 1000) {
        const message = `A comment can be at most ${1000} characters.`;
        throw new HttpError(400, message, { body: message });
    }
    return body;
}

function commentId(req: Request): string {
    const id = String(req.params.id);
    if (!UUID.test(id)) throw new HttpError(404, NO_SUCH_COMMENT);
    return id;
}

interface CommentRow {
    id: string;
    parent_id: string | null;
    body: string;
    created_at: Date;
    updated_at: Date | null;
    author_id: string;
    username: string;
    avatar_updated_at: Date | null;
    like_count: number;
    liked_by_me: boolean;
}

const SELECT_COMMENTS = `
    SELECT c.id, c.parent_id, c.body, c.created_at, c.updated_at,
           u.id AS author_id, u.username, u.avatar_updated_at,
           (SELECT count(*) FROM comment_likes WHERE comment_id = c.id)::int AS like_count,
           ($1::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM comment_likes WHERE comment_id = c.id AND owner_id = $1::uuid)) 
           AS liked_by_me
    FROM comments c
    JOIN users u ON u.id = c.owner_id`;

function toReply(row: CommentRow): ReplyDTO {
    return {
        id: row.id,
        author: { id: row.author_id, userName: row.username, avatarUrl: avatarUrl(row.author_id, row.avatar_updated_at) },
        body: row.body,
        createdAt: row.created_at.toISOString(),
        editedAt: row.updated_at === null ? null : row.updated_at.toISOString(),
        likeCount: row.like_count,
        likedByMe: row.liked_by_me
    };
}

async function loadReply(id: string, viewerId: string | null): Promise<ReplyDTO> {
    const [row] = await query<CommentRow>(`${SELECT_COMMENTS} WHERE c.id = $2`, [viewerId, id]);
    if (row === undefined) throw new HttpError(404, NO_SUCH_COMMENT);
    return toReply(row);
}

type Target = { column: 'stock' | 'recommendation_list'; value: string };

async function findTarget(kind: 'stock' | 'list', key: string, viewerId: string | null): Promise<Target | null> {
    if (kind === 'stock') {
        const symbol = key.trim().toUpperCase();
        const [stock] = await query('SELECT 1 FROM stocks WHERE symbol = $1', [symbol]);
        if (stock === undefined) throw new HttpError(404, `There is no stock ${symbol}.`);
        return { column: 'stock', value: symbol };
    }

    if (!UUID.test(key)) throw new HttpError(404, "There is no list with that id.");
    const [list] = await query<{ owner_id: string; published_at: Date | null }>(
        'SELECT owner_id, published_at FROM recommendation_lists WHERE id = $1', [key]);
    if (list === undefined || (list.published_at === null && list.owner_id !== viewerId)) throw new HttpError(404, "There is no list with that id.");
    return list.published_at === null ? null : { column: 'recommendation_list', value: key };
}

async function listComments(kind: 'stock' | 'list', key: string, req: Request, res: Response<CommentPage>) {
    const viewerId = req.userId ?? null;
    const target = await findTarget(kind, key, viewerId);
    const requested = Number(req.query.page ?? 1);
    const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
    if (target === null) {
        res.json({ items: [], total: 0, page, pageSize: 10 });
        return;
    }

    const order = req.query.sort === 'liked' ? '(SELECT count(*) FROM comment_likes WHERE comment_id = c.id) DESC, c.created_at DESC, c.id' : 'c.created_at DESC, c.id';
    const [count] = await query<{ total: number }>(`SELECT count(*)::int AS total FROM comments c WHERE c.parent_id IS NULL AND c.${target.column} = $1`, [target.value]);
    const pageRows = await query<{ id: string }>(`SELECT c.id FROM comments c WHERE c.parent_id IS NULL AND c.${target.column} = $1 ORDER BY ${order} LIMIT ${10} OFFSET ${(page - 1) * 10}`, [target.value]);
    const ids = pageRows.map(row => row.id);

    const tops = await query<CommentRow>(`${SELECT_COMMENTS} WHERE c.id = ANY($2::uuid[])`, [viewerId, ids]);
    const replies = await query<CommentRow>(`${SELECT_COMMENTS} WHERE c.parent_id = ANY($2::uuid[]) ORDER BY c.created_at, c.id`, [viewerId, ids]);

    const byId = new Map(tops.map(row => [row.id, row]));
    const items: CommentDTO[] = ids.map(id => ({
        ...toReply(byId.get(id)!),
        replies: replies.filter(reply => reply.parent_id === id).map(toReply)
    }));
    res.json({ items, total: count.total, page, pageSize: 10 });
}

export const getStockComments = (req: Request, res: Response<CommentPage>) => listComments('stock', String(req.params.symbol), req, res);
export const getListComments = (req: Request, res: Response<CommentPage>) => listComments('list', String(req.params.id), req, res);

async function postComment(kind: 'stock' | 'list', key: string, req: Request, res: Response<CommentDTO>) {
    const userId = requireUser(req);
    const body = parseBody(req.body?.body);
    const target = await findTarget(kind, key, userId);
    if (target === null) throw new HttpError(409, 'A draft has no comments. Publish first.');

    const [created] = await query<{ id: string }>(
        `INSERT INTO comments (owner_id, ${target.column}, body) VALUES ($1, $2, $3) RETURNING id`,
        [userId, target.value, body]);
    res.status(201).json({ ...(await loadReply(created.id, userId)), replies: [] });
}

export const postStockComment = (req: Request, res: Response<CommentDTO>) => postComment('stock', String(req.params.symbol), req, res);
export const postListComment = (req: Request, res: Response<CommentDTO>) => postComment('list', String(req.params.id), req, res);

export async function replyToComment(req: Request, res: Response<ReplyDTO>) {
    const userId = requireUser(req);
    const parentId = commentId(req);
    const body = parseBody(req.body?.body);

    const [parent] = await query<{ parent_id: string | null; stock: string | null; recommendation_list: string | null }>('SELECT parent_id, stock, recommendation_list FROM comments WHERE id = $1', [parentId]);
    if (parent === undefined) throw new HttpError(404, NO_SUCH_COMMENT);
    if (parent.parent_id !== null) throw new HttpError(400, 'There is only one level of replies.');

    const [created] = await query<{ id: string }>(
        `INSERT INTO comments (owner_id, stock, recommendation_list, parent_id, body) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [userId, parent.stock, parent.recommendation_list, parentId, body]);
    res.status(201).json(await loadReply(created.id, userId));
}

async function requireAuthor(id: string, userId: string): Promise<void> {
    const [comment] = await query<{ owner_id: string }>('SELECT owner_id FROM comments WHERE id = $1', [id]);
    if (comment === undefined) throw new HttpError(404, NO_SUCH_COMMENT);
    if (comment.owner_id !== userId) throw new HttpError(403, 'Only the author can change a comment.');
}

export async function editComment(req: Request, res: Response<ReplyDTO>) {
    const userId = requireUser(req);
    const id = commentId(req);
    const body = parseBody(req.body?.body);
    await requireAuthor(id, userId);

    await query('UPDATE comments SET body = $2, updated_at = now() WHERE id = $1 AND owner_id = $3', [id, body, userId]);
    res.json(await loadReply(id, userId));
}

export async function deleteComment(req: Request, res: Response) {
    const userId = requireUser(req);
    const id = commentId(req);
    await requireAuthor(id, userId);
    await query('DELETE FROM comments WHERE id = $1 AND owner_id = $2', [id, userId]);
    res.status(204).end();
}

async function likeState(id: string, userId: string): Promise<LikeState> {
    const [state] = await query<{ liked: boolean; likeCount: number }>(
        `SELECT EXISTS (SELECT 1 FROM comment_likes WHERE comment_id = $1 AND owner_id = $2) AS liked, (SELECT count(*) 
        FROM comment_likes WHERE comment_id = $1)::int AS "likeCount"`, [id, userId]);
    return state;
}

export async function likeComment(req: Request, res: Response<LikeState>) {
    const userId = requireUser(req);
    const id = commentId(req);
    const [comment] = await query('SELECT 1 FROM comments WHERE id = $1', [id]);
    if (comment === undefined) throw new HttpError(404, NO_SUCH_COMMENT);

    await query('INSERT INTO comment_likes (comment_id, owner_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, userId]);
    res.json(await likeState(id, userId));
}

export async function unlikeComment(req: Request, res: Response<LikeState>) {
    const userId = requireUser(req);
    const id = commentId(req);
    const [comment] = await query('SELECT 1 FROM comments WHERE id = $1', [id]);
    if (comment === undefined) throw new HttpError(404, NO_SUCH_COMMENT);

    await query('DELETE FROM comment_likes WHERE comment_id = $1 AND owner_id = $2', [id, userId]);
    res.json(await likeState(id, userId));
}