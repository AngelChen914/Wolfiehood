import type { Request, Response } from 'express';
import type { RecommendationListPage } from '@wolfie-lists/shared';
import { query } from '../db';

const PAGE_SIZE = 10;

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

function escapeLike(text: string): string {
    return text.replace(/[\\%_]/g, '\\$&');
}

export async function getRecommendationLists(req: Request, res: Response<RecommendationListPage>) {
    const userId = req.userId ?? null;
    const owner = String(req.query.owner ?? '').trim();
    const symbol = String(req.query.symbol ?? '').trim().toUpperCase();
    const sort = String(req.query.sort ?? 'date_desc');

    const requestedPage = Number(req.query.page ?? 1);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const offset = (page - 1) * PAGE_SIZE;
    const orderBy = SORTS[sort] ?? SORTS.date_desc;

    const values: unknown[] = [userId];
    const filters: string[] = [owner === '' && symbol === '' ? `(CASE WHEN $1::uuid IS NULL THEN rl.published_at IS NOT NULL ELSE rl.owner_id = $1::uuid END)` : `(rl.published_at IS NOT NULL OR rl.owner_id = $1::uuid)`];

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
            rl.updated_at AS "updatedAt"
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
         LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
        values
    );

    res.json({ items: rows, total: count.total, page, pageSize: PAGE_SIZE });
}