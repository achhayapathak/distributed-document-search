import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../utils/ApiError';
import { searchDocuments } from '../services/search.service';

/**
 * GET /search?q={query}&tenant={tenantId}&page={page}&pageSize={pageSize}
 * Search documents using Elasticsearch with Redis caching and tenant isolation.
 */
export const search = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    const query = req.query.q as string;
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = Math.min(parseInt(req.query.pageSize as string) || 10, 100);

    if (!query || query.trim().length === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Search query "q" is required');
    }

    const results = await searchDocuments(tenantId, query, page, pageSize);

    res.status(StatusCodes.OK).json({
      status: 'success',
      data: results,
    });
  } catch (error) {
    next(error);
  }
};
