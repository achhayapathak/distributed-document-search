import { Router } from 'express';
import { search } from '../controllers/search.controller';
import { tenantResolver } from '../middlewares/tenantResolver';
import { tenantLimiter } from '../middlewares/rateLimit';

const router = Router();

// Search requires tenant resolution and per-tenant rate limiting
router.use(tenantResolver);
router.use(tenantLimiter);

// GET /search?q={query}&page={page}&pageSize={pageSize}
router.get('/', search);

export default router;
