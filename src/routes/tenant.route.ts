import { Router } from 'express';
import { createTenant, listTenants } from '../controllers/tenant.controller';

const router = Router();

// POST /tenants — Create a new tenant
router.post('/', createTenant);

// GET /tenants — List all tenants
router.get('/', listTenants);

export default router;
