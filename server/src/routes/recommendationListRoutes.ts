import { Router } from 'express';
import { getRecommendationLists, getRecommendationList } from '../controllers/recommendationListController';
import { createRecommendationList, saveRecommendationList } from '../controllers/recommendationListEditController';
import { deleteRecommendationList, likeRecommendationList, unlikeRecommendationList, duplicateRecommendationList } from '../controllers/recommendationListActionController';
import { authenticate } from '../middleware/authenticate';
import { addRecommendationListItem } from '../controllers/recommendationListEditController';

const router = Router();

router.get('/', getRecommendationLists);
router.post('/', authenticate, createRecommendationList);

router.get('/:id', getRecommendationList);
router.put('/:id', authenticate, saveRecommendationList);
router.delete('/:id', authenticate, deleteRecommendationList);

router.put('/:id/like', authenticate, likeRecommendationList);
router.delete('/:id/like', authenticate, unlikeRecommendationList);
router.post('/:id/duplicate', authenticate, duplicateRecommendationList);
router.post('/:id/items', authenticate, addRecommendationListItem);

export default router;