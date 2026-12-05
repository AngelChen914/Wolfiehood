/**
 * userRoutes.ts
 *
 * Mounted at /api/users, behind authenticate. Note the avatar upload: a route
 * can have middleware of its own, so uploadAvatar is a link in the chain for
 * this one route only, and runs before setAvatar does.
 */
import { Router } from 'express';
import { getAvatar, getMe, updateUser } from '../controllers/userController';
// import {listUserDrafts} from '../controllers/listController';
import { authenticate } from '../middleware/authenticate';
import { uploadAvatar } from '../middleware/uploadAvatar';

const router = Router();

router.get('/:userId/avatar', getAvatar);

router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, uploadAvatar, updateUser);
// todo: need to edit listController
// router.get('/self/drafts', authenticate, listUserDrafts);

export default router;