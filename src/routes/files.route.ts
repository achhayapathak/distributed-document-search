import { Router, Request, Response } from 'express';
import path from 'path';
import { env } from '../config/env';

const router = Router();

/**
 * GET /files/:tenantId/:filename
 * Serve files from the simulated S3 storage.
 * This simulates CloudFront CDN serving presigned S3 URLs.
 */
router.get('/:tenantId/:filename', (req: Request, res: Response) => {
  const tenantId = req.params.tenantId as string;
  const filename = req.params.filename as string;
  const filePath = path.resolve(env.STORAGE_PATH, tenantId, filename);

  res.sendFile(filePath, (err) => {
    if (err) {
      res.status(404).json({
        status: 'error',
        message: 'File not found',
      });
    }
  });
});

export default router;
