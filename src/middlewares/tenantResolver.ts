import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../utils/ApiError';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

/**
 * Middleware to resolve and validate the X-Tenant-ID header.
 * Ensures the tenant exists in the database before allowing the request to proceed.
 *
 * Simulates what an API Gateway would do in production (validate JWT, extract tenant, etc.)
 */
export const tenantResolver = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;

    if (!tenantId) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'X-Tenant-ID header is required'
      );
    }

    // Validate tenant exists
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new ApiError(
        StatusCodes.UNAUTHORIZED,
        `Tenant "${tenantId}" not found`
      );
    }

    logger.debug(`Tenant resolved: ${tenant.name} (${tenant.id})`);
    next();
  } catch (error) {
    next(error);
  }
};
