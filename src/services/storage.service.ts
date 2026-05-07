import fs from 'fs';
import path from 'path';
import { env } from '../config/env';
import { logger } from '../config/logger';

/**
 * Simulated S3 storage service using local filesystem.
 * In production, this would be replaced with actual AWS S3 SDK calls.
 */
export class StorageService {
  private basePath: string;

  constructor() {
    this.basePath = path.resolve(env.STORAGE_PATH);
    this.ensureDirectory(this.basePath);
  }

  /**
   * Upload a file to simulated S3 storage.
   * @returns The storage path (simulated S3 URL)
   */
  async uploadFile(
    tenantId: string,
    documentId: string,
    fileBuffer: Buffer,
    originalName: string
  ): Promise<string> {
    const tenantDir = path.join(this.basePath, tenantId);
    this.ensureDirectory(tenantDir);

    const ext = path.extname(originalName);
    const fileName = `${documentId}${ext}`;
    const filePath = path.join(tenantDir, fileName);

    await fs.promises.writeFile(filePath, fileBuffer);
    logger.info(`File stored: ${filePath}`);

    // Return a relative path that acts as the "S3 URL"
    return `${tenantId}/${fileName}`;
  }

  /**
   * Read a file from simulated S3 storage.
   */
  async getFile(storagePath: string): Promise<Buffer> {
    const fullPath = path.join(this.basePath, storagePath);
    return fs.promises.readFile(fullPath);
  }

  /**
   * Delete a file from simulated S3 storage.
   */
  async deleteFile(storagePath: string): Promise<void> {
    const fullPath = path.join(this.basePath, storagePath);
    try {
      await fs.promises.unlink(fullPath);
      logger.info(`File deleted: ${fullPath}`);
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
      logger.warn(`File not found for deletion: ${fullPath}`);
    }
  }

  /**
   * Generate a presigned-URL-like path for file access.
   * In production, this would generate a time-limited S3 presigned URL.
   */
  generatePresignedUrl(storagePath: string): string {
    const baseUrl = `http://localhost:${env.PORT}`;
    return `${baseUrl}/files/${storagePath}`;
  }

  private ensureDirectory(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export const storageService = new StorageService();
