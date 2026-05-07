import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../utils/ApiError';
import { ingestDocument, getDocumentById, deleteDocument } from '../services/document.service';

/**
 * POST /documents
 * Ingest a new document. Accepts multipart form data with a file and title.
 * Returns 202 Accepted — processing happens asynchronously via RabbitMQ.
 */
export const createDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    const { title } = req.body;

    if (!title) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Title is required');
    }

    if (!req.file) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'File is required');
    }

    const result = await ingestDocument(tenantId, title, req.file);

    res.status(StatusCodes.ACCEPTED).json({
      status: 'accepted',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /documents/:id
 * Retrieve document details including a presigned URL for download.
 */
export const getDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    const id = req.params.id as string;

    const document = await getDocumentById(tenantId, id);

    if (!document) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Document not found');
    }

    res.status(StatusCodes.OK).json({
      status: 'success',
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /documents/:id
 * Remove a document from all storage layers.
 * Returns 204 No Content on success.
 */
export const removeDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    const id = req.params.id as string;

    const deleted = await deleteDocument(tenantId, id);

    if (!deleted) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Document not found');
    }

    res.status(StatusCodes.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};
