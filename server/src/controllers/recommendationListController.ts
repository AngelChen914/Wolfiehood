import type { Request, Response } from 'express';
import type { RecommendationListPage, RatingValue, RecommendationItemDTO, RecommendationListDTO } from '@wolfie-lists/shared';
import { query } from '../db';
import { HttpError } from '../middleware/errorHandlers';
import { avatarUrl } from '../dto/userDTO';
import { isUuid } from '../rules';

const NO_SUCH_LIST = 'There is no list with that id.';

interface ListRow {
    id: string;
    owner: string;
    description: string;
    symbols: string[];
    itemCount: number;
    likeCount: number;
    commentCount: number;
    publishedAt: string | null;
    updatedAt: string;
    ownerId: string;
}

interface HeaderRow {
    id: string;
    owner_id: string;
    username: string;
    avatar_updated_at: Date | null;
    description: string;
    published_at: Date | null;
    updated_at: Date;
    item_count: number;
    like_count: number;
    comment_count: number;
    liked_by_me: boolean;
}

interface ItemRow {
    symbol: string;
    name: string;
    rating: number;
    price: string | null;
    day_change_pct: string | null;
    target_price: string | null;
    note: string | null;
}

interface DraftRow {
    id: string;
    updated_at: Date;
    stock_count: number;
    contains_symbol: boolean;
}

const SORTS: Record<string, string> = {
    date_desc: 'COALESCE(rl.published_at, rl.updated_at) DESC',
    date_asc: 'COALESCE(rl.published_at, rl.updated_at) ASC',
    likes_desc: 'like_count DESC',
    likes_asc: 'like_count ASC',
    comments_desc: 'comment_count DESC',
    comments_asc: 'comment_count ASC',
    owner_asc: 'u.username ASC',
    owner_desc: 'u.username DESC',
    stocks_desc: 'item_count DESC',
    stocks_asc: 'item_count ASC'
};

const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));

function escapeLike(text: string): string {
    return text.replace(/[\\%_]/g, '\\$&');
}

export async function getRecommendationLists(req: Request, res: Response<RecommendationListPage>) {
    const userId = req.userId ?? null;
    const ownerId = String(req.query.ownerId ?? '').trim();
    const owner = String(req.query.owner ?? '').trim();
    const symbol = String(req.query.symbol ?? '').trim().toUpperCase();
    const sort = String(req.query.sort ?? 'date_desc');

    const requestedPage = Number(req.query.page ?? 1);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const offset = (page - 1) * 10;
    const orderBy = SORTS[sort] ?? SORTS.date_desc;

    const values: unknown[] = [userId];
    const mine = owner === '' && ownerId === '' && symbol === '';
    const filters: string[] = [mine ? `(CASE WHEN $1::uuid IS NULL THEN rl.published_at IS NOT NULL ELSE rl.owner_id = $1::uuid END)` : `(rl.published_at IS NOT NULL OR rl.owner_id = $1::uuid)`];

    if (ownerId !== '' && !isUuid(ownerId)) {
        res.json({ items: [], total: 0, page, pageSize: 10 });
        return;
    }

    if (ownerId !== '') {
        values.push(ownerId);
        filters.push(`rl.owner_id = $${values.length}::uuid AND rl.published_at IS NOT NULL`);
    }

    if (owner !== '') {
        values.push(`%${escapeLike(owner)}%`);
        filters.push(`u.username ILIKE $${values.length}`);
    }

    if (symbol !== '') {
        values.push(symbol);
        filters.push(`
            EXISTS (
                SELECT 1 FROM recommendation_items ri
                 WHERE ri.list_id = rl.id AND ri.stock = $${values.length}
            )
        `);
    }

    const where = filters.join(' AND ');

    const [count] = await query<{ total: number }>(
        `SELECT count(*)::int AS total FROM recommendation_lists rl JOIN users u ON u.id = rl.owner_id WHERE ${where}`,
        values
    );

    const rows = await query<ListRow>(
        `SELECT
            rl.id,
            u.username AS owner,
            rl.description,
            COALESCE(items.symbols, ARRAY[]::text[]) AS symbols,
            COALESCE(items.item_count, 0)::int AS "itemCount",
            COALESCE(likes.like_count, 0)::int AS "likeCount",
            COALESCE(comments.comment_count, 0)::int AS "commentCount",
            rl.published_at AS "publishedAt",
            rl.updated_at AS "updatedAt",
            rl.owner_id AS "ownerId"
         FROM recommendation_lists rl
         JOIN users u ON u.id = rl.owner_id
         LEFT JOIN LATERAL (
             SELECT
                 count(*) AS item_count,
                 ARRAY(
                     SELECT ri.stock
                       FROM recommendation_items ri
                      WHERE ri.list_id = rl.id
                      ORDER BY ri.position
                      LIMIT 5
                 ) AS symbols
               FROM recommendation_items ri
              WHERE ri.list_id = rl.id
         ) items ON true
         LEFT JOIN LATERAL (
             SELECT count(*) AS like_count
               FROM list_likes ll
              WHERE ll.list_id = rl.id
         ) likes ON true
         LEFT JOIN LATERAL (
             SELECT count(*) AS comment_count
               FROM comments c
              WHERE c.recommendation_list = rl.id
         ) comments ON true
         WHERE ${where}
         ORDER BY ${orderBy}, rl.id
         LIMIT ${10} OFFSET ${offset}`,
        values
    );

    res.json({ items: rows, total: count.total, page, pageSize: 10 });
}

export async function getRecommendationList(req: Request, res: Response<RecommendationListDTO>) {
    res.json(await loadList(String(req.params.id), req.userId ?? null));
}

export async function loadList(id: string, userId: string | null): Promise<RecommendationListDTO> {
    if (!isUuid(id)) throw new HttpError(404, NO_SUCH_LIST);

    const [list] = await query<HeaderRow>(
        `SELECT rl.id, rl.owner_id, u.username, u.avatar_updated_at, rl.description,
                rl.published_at, rl.updated_at,
                (SELECT count(*) FROM recommendation_items WHERE list_id = rl.id)::int AS item_count,
                (SELECT count(*) FROM list_likes WHERE list_id = rl.id)::int AS like_count,
                (SELECT count(*) FROM comments WHERE recommendation_list = rl.id)::int AS comment_count,
                ($2::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM list_likes WHERE list_id = rl.id AND owner_id = $2::uuid)) AS liked_by_me
           FROM recommendation_lists rl
           JOIN users u ON u.id = rl.owner_id
           WHERE rl.id = $1 AND (rl.published_at IS NOT NULL OR rl.owner_id = $2::uuid)`,
        [id, userId]);
    if (list === undefined) throw new HttpError(404, NO_SUCH_LIST);

    const rows = await query<ItemRow>(
        `SELECT ri.stock AS symbol, s.stock_name AS name, ri.rating,
                t.stock_close AS price, t.day_change_pct, ri.target_price, ri.note
            FROM recommendation_items ri
            JOIN stocks s ON s.symbol = ri.stock
            LEFT JOIN stats t ON t.symbol = ri.stock
            WHERE ri.list_id = $1
            ORDER BY ri.position`,
        [list.id]);

    const items: RecommendationItemDTO[] = rows.map((row) => ({
        symbol: row.symbol,
        name: row.name,
        rating: row.rating as RatingValue,
        price: toNumber(row.price),
        dayChangePct: toNumber(row.day_change_pct),
        targetPrice: toNumber(row.target_price),
        note: row.note
    }));

    return {
        id: list.id,
        owner: list.username,
        ownerId: list.owner_id,
        ownerAvatarUrl: avatarUrl(list.owner_id, list.avatar_updated_at),
        description: list.description,
        itemCount: list.item_count,
        likeCount: list.like_count,
        commentCount: list.comment_count,
        publishedAt: list.published_at === null ? null : list.published_at.toISOString(),
        updatedAt: list.updated_at.toISOString(),
        isMine: userId !== null && userId === list.owner_id,
        likedByMe: list.liked_by_me,
        items
    };
}

export async function listUserDrafts(req: Request, res: Response) {
    const userId = req.userId;

    if (!userId) throw new HttpError(401, 'Log in first.');

    const symbol = String(req.query.symbol ?? '').trim().toUpperCase().replace(/\./g, '-');

    const rows = await query<DraftRow>(
        `SELECT rl.id, rl.updated_at, count(ri.stock)::int AS stock_count,
            COALESCE(bool_or(replace(upper(ri.stock), '.', '-') = $2), false) AS contains_symbol
        FROM recommendation_lists rl
        LEFT JOIN recommendation_items ri ON ri.list_id = rl.id
        WHERE rl.owner_id = $1 AND rl.published_at IS NULL
        GROUP BY rl.id
        ORDER BY rl.updated_at DESC`,
        [userId, symbol]
    );

    res.json(rows.map((row) => ({
        id: row.id,
        updatedAt: row.updated_at.toISOString(),
        stockCount: row.stock_count,
        containsSymbol: row.contains_symbol
    })));
}