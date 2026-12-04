import { Router } from 'express';
import { getOverview } from '../controllers/overviewController';
import { listSectors, searchStocks } from '../controllers/stockController';

const router = Router();
router.get('/overview', getOverview);
router.get('/stocks', searchStocks);
router.get('/sectors', listSectors);

export default router;