/**
 * userController.ts
 *
 * The logged in user's own account. Every route here is behind authenticate,
 * and every one of them is about "me": there is no route that takes another
 * user's id, so there is no way to ask about anyone else.
 */
import type { Request, Response } from 'express';
import { detectImageType, validatePassword, validateAvatar, validateUserName, type UserDTO } from '@wolfie-lists/shared';
import { query } from '../db';
import { toUserJSON, USER_COLUMNS, type UserRow } from '../dto/userDTO';
import { hashPassword, passwordMatches } from '../auth/passwords';
import { currentUserId } from '../middleware/authenticate';
import { HttpError } from '../middleware/errorHandlers';

/** GET /api/users/me, which is also how the client asks "am I logged in?" */
export async function getMe(req: Request, res: Response<UserDTO>) {
    const [user] = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [currentUserId(req)]);
    res.json(toUserJSON(existing(user)));
}

export async function updateUser(req: Request, res: Response<UserDTO>) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const userId = currentUserId(req);
    const sets: string[] = [];
    const values: unknown[] = [];
    const set = (column: string, value: unknown) => {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
    };

    if (body.userName !== undefined) {
        if (typeof body.userName !== 'string') throw new HttpError(400, 'The user name must be text.', { userName: 'The user name must be text.' });
        const problem = validateUserName(body.userName);
        if (problem) throw new HttpError(400, problem, { userName: problem });
        set('username', body.userName.trim());
    }

    if (body.sharePortfolio !== undefined) {
        if (body.sharePortfolio !== 'true' && body.sharePortfolio !== 'false' && typeof body.sharePortfolio !== 'boolean') {
            throw new HttpError(400, 'sharePortfolio must be true or false.');
        }
        set('is_public', body.sharePortfolio === true || body.sharePortfolio === 'true');
    }

    if (req.file !== undefined) {
        const problem = validateAvatar(req.file.buffer);
        if (problem) throw new HttpError(400, problem, { avatar: problem });
        set('avatar', req.file.buffer);
        set('avatar_type', detectImageType(req.file.buffer));
        sets.push('avatar_updated_at = now()');
    }

    if (body.newPassword !== undefined || body.currentPassword !== undefined) {
        const { currentPassword, newPassword } = body;
        if (typeof newPassword !== 'string' || typeof currentPassword !== 'string') {
            throw new HttpError(400, 'The current password and a new one are both required.');
        }
        const problem = validatePassword(newPassword);
        if (problem) throw new HttpError(400, problem, { newPassword: problem });

        const [row] = await query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [userId]);
        if (!(await passwordMatches(currentPassword, existing(row).password_hash))) {
            throw new HttpError(400, 'The current password is not correct.', { currentPassword: 'The current password is not correct.' });
        }
        set('password_hash', await hashPassword(newPassword));
    }

    if (sets.length === 0) throw new HttpError(400, 'There is nothing to change.');

    values.push(userId);
    const [user] = await query<UserRow>(
        `UPDATE users SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING ${USER_COLUMNS}`, values);
    res.json(toUserJSON(existing(user)));
}

export async function getAvatar(req: Request, res: Response) {
    const userId = String(req.params.userId);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        throw new HttpError(404, 'There is no such avatar.');
    }
    const [user] = await query<{ avatar: Buffer | null; avatar_type: string | null }>(
        'SELECT avatar, avatar_type FROM users WHERE id = $1', [userId]);
    if (user === undefined || user.avatar === null || user.avatar_type === null) {
        throw new HttpError(404, 'There is no such avatar.');
    }

    res.type(user.avatar_type).set('Cache-Control', 'public, max-age=86400').set('X-Content-Type-Options', 'nosniff').send(user.avatar);
}

/**
 * The token said who this is, but the account may have gone since it was made,
 * in which case the token is no longer good for anything.
 */
function existing<Row>(user: Row | undefined): Row {
    if (user === undefined) throw new HttpError(401, 'You need to log in first.');
    return user;
}