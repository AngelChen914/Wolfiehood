import { Router } from 'express';
import { getInvestor, searchInvestors } from '../controllers/investorController';
import { optionalAuthenticate } from '../middleware/authenticate';

const router = Router();

router.get('/', optionalAuthenticate, searchInvestors);
router.get('/:userId', optionalAuthenticate, getInvestor);

export default router;
