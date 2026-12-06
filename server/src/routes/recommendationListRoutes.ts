import { Router } from 'express';
import { getRecommendationLists, getRecommendationList } from '../controllers/recommendationListController';

const router = Router();

router.get('/', getRecommendationLists);
router.get('/:id', getRecommendationList);


export default router;