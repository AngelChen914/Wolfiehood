import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate';
import { deleteComment, editComment, getListComments, getStockComments, likeComment, postListComment, postStockComment, replyToComment, unlikeComment } from '../controllers/commentController';

const router = Router();

router.get('/stocks/:symbol/comments', optionalAuthenticate, getStockComments);
router.post('/stocks/:symbol/comments', authenticate, postStockComment);
router.get('/lists/:id/comments', optionalAuthenticate, getListComments);
router.post('/lists/:id/comments', authenticate, postListComment);
router.post('/comments/:id/replies', authenticate, replyToComment);
router.patch('/comments/:id', authenticate, editComment);
router.delete('/comments/:id', authenticate, deleteComment);
router.put('/comments/:id/like', authenticate, likeComment);
router.delete('/comments/:id/like', authenticate, unlikeComment);

export default router;