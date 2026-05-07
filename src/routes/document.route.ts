import { Router } from 'express';
import multer from 'multer';
import { createDocument, getDocument, removeDocument } from '../controllers/document.controller';
import { tenantResolver } from '../middlewares/tenantResolver';
import { tenantLimiter } from '../middlewares/rateLimit';

const router = Router();

// Configure multer for in-memory file storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
  },
});

// All document routes require tenant resolution and per-tenant rate limiting
router.use(tenantResolver);
router.use(tenantLimiter);

// POST /documents — Ingest a new document
router.post('/', upload.single('file'), createDocument);

// GET /documents/:id — Retrieve document details
router.get('/:id', getDocument);

// DELETE /documents/:id — Remove a document
router.delete('/:id', removeDocument);

export default router;
