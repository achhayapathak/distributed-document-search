import { prisma } from '../config/prisma';
import { storageService } from './storage.service';
import { publishToQueue } from '../config/rabbitmq';
import { esClient } from '../config/elasticsearch';
import { redis } from '../config/redis';
import { logger } from '../config/logger';
import { v4 as uuidv4 } from 'uuid';

export interface DocumentIngestionResult {
  id: string;
  status: string;
  message: string;
}

export interface DocumentDetails {
  id: string;
  tenantId: string;
  title: string;
  contentType: string;
  fileSize: number;
  status: string;
  presignedUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Ingest a new document:
 * 1. Store file in simulated S3
 * 2. Write metadata to PostgreSQL
 * 3. Push processing job to RabbitMQ
 * 4. Return 202 Accepted immediately
 */
export async function ingestDocument(
  tenantId: string,
  title: string,
  file: Express.Multer.File
): Promise<DocumentIngestionResult> {
  const documentId = uuidv4();

  // S1: Upload file to simulated S3
  const storagePath = await storageService.uploadFile(
    tenantId,
    documentId,
    file.buffer,
    file.originalname
  );

  // S2: Write metadata to PostgreSQL
  const document = await prisma.document.create({
    data: {
      id: documentId,
      tenantId,
      title,
      filePath: storagePath,
      contentType: file.mimetype,
      fileSize: file.size,
      status: 'processing',
    },
  });

  // S3: Push metadata and storage path to RabbitMQ for async processing
  await publishToQueue({
    documentId: document.id,
    tenantId,
    title,
    storagePath,
    contentType: file.mimetype,
  });

  logger.info(`Document ${document.id} ingested for tenant ${tenantId}`);

  return {
    id: document.id,
    status: 'processing',
    message: 'Document accepted for processing. It will be searchable once indexing completes.',
  };
}

/**
 * Get document details by ID with caching.
 * 1. Check Redis cache
 * 2. On miss, query PostgreSQL
 * 3. Generate presigned URL
 */
export async function getDocumentById(
  tenantId: string,
  documentId: string
): Promise<DocumentDetails | null> {
  const cacheKey = `doc:${tenantId}:${documentId}`;

  // S1: Check Redis cache
  const cached = await redis.get(cacheKey);
  if (cached) {
    logger.debug(`Cache hit for document ${documentId}`);
    return JSON.parse(cached);
  }

  // S2: Cache miss — query PostgreSQL
  const document = await prisma.document.findFirst({
    where: {
      id: documentId,
      tenantId,
    },
  });

  if (!document) return null;

  const result: DocumentDetails = {
    id: document.id,
    tenantId: document.tenantId,
    title: document.title,
    contentType: document.contentType,
    fileSize: Number(document.fileSize),
    status: document.status,
    presignedUrl: storageService.generatePresignedUrl(document.filePath),
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };

  // Cache the result
  await redis.setex(cacheKey, 300, JSON.stringify(result));
  logger.debug(`Cached document ${documentId}`);

  return result;
}

/**
 * Delete a document:
 * 1. Delete from simulated S3
 * 2. Delete metadata from PostgreSQL
 * 3. Delete from Elasticsearch index
 * 4. Invalidate Redis cache
 */
export async function deleteDocument(tenantId: string, documentId: string): Promise<boolean> {
  const document = await prisma.document.findFirst({
    where: {
      id: documentId,
      tenantId,
    },
  });

  if (!document) return false;

  // S1: Delete from simulated S3
  await storageService.deleteFile(document.filePath);

  // S2: Delete from PostgreSQL
  await prisma.document.delete({ where: { id: documentId } });

  // S3: Delete from Elasticsearch
  try {
    await esClient.deleteByQuery({
      index: 'documents',
      query: {
        bool: {
          must: [
            { term: { documentId } },
            { term: { tenantId } },
          ],
        },
      },
    });
  } catch (error) {
    logger.warn(`Failed to delete document ${documentId} from Elasticsearch:`, error);
  }

  // Invalidate Redis cache
  await redis.del(`doc:${tenantId}:${documentId}`);

  // Also invalidate any search caches for this tenant
  const searchKeys = await redis.keys(`search:${tenantId}:*`);
  if (searchKeys.length > 0) {
    await redis.del(...searchKeys);
  }

  logger.info(`Document ${documentId} deleted for tenant ${tenantId}`);
  return true;
}
