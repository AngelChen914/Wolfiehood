import { Router } from 'express';
import { getOverview } from '../controllers/overviewController';
import { listSectors, searchStocks, getStock } from '../controllers/stockController';

const router = Router();
router.get('/overview', getOverview);
router.get('/stocks', searchStocks);
router.get('/sectors', listSectors);
router.get('/stocks/:symbol', getStock);

export default router;