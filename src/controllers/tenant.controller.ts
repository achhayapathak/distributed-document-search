import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../utils/ApiError';
import { prisma } from '../config/prisma';

/**
 * POST /tenants
 * Create a new tenant for multi-tenancy support.
 */
export const createTenant = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name } = req.body;

    if (!name || name.trim().length === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Tenant name is required');
    }

    const tenant = await prisma.tenant.create({
      data: { name: name.trim() },
    });

    res.status(StatusCodes.CREATED).json({
      status: 'success',
      data: {
        id: tenant.id,
        name: tenant.name,
        createdAt: tenant.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /tenants
 * List all tenants.
 */
export const listTenants = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenants = await prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
    });

    res.status(StatusCodes.OK).json({
      status: 'success',
      data: tenants,
    });
  } catch (error) {
    next(error);
  }
};
