import { Router } from 'express';
import { getRecommendationLists } from '../controllers/recommendationListController';
const router = Router();

router.get('/', getRecommendationLists);

export default router;