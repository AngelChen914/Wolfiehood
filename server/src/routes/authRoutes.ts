/**
 * authRoutes.ts
 *
 * Mounted at /api/auth, and the one router NOT behind authenticate: nobody has
 * a token before they register or log in.
 */
import { Router } from 'express';
import { login, logout, register } from '../controllers/authController';
import { uploadAvatar } from '../middleware/uploadAvatar';

const router = Router();

router.post('/register',uploadAvatar, register);
router.post('/login', login);
router.post('/logout', logout);

export default router;
