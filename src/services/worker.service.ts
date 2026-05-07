import { getRabbitChannel, DOCUMENT_QUEUE } from '../config/rabbitmq';
import { esClient } from '../config/elasticsearch';
import { prisma } from '../config/prisma';
import { storageService } from './storage.service';
import { logger } from '../config/logger';
const pdfParse = require('pdf-parse');

interface DocumentMessage {
  documentId: string;
  tenantId: string;
  title: string;
  storagePath: string;
  contentType: string;
}

/**
 * Start the background worker that consumes messages from RabbitMQ.
 *
 * Flow:
 * 1. Consume from document-processing queue
 * 2. Fetch document from simulated S3
 * 3. Extract text content
 * 4. Index in Elasticsearch with tenantId isolation
 * 5. Update document status in PostgreSQL
 */
export async function startWorker(): Promise<void> {
  const channel = getRabbitChannel();

  logger.info('Worker started. Consuming from queue: ' + DOCUMENT_QUEUE);

  channel.consume(
    DOCUMENT_QUEUE,
    async (msg) => {
      if (!msg) return;

      const message: DocumentMessage = JSON.parse(msg.content.toString());
      const { documentId, tenantId, title, storagePath, contentType } = message;

      logger.info(`Processing document ${documentId} for tenant ${tenantId}`);

      try {
        // Step 1: Fetch document from simulated S3
        const fileBuffer = await storageService.getFile(storagePath);

        // Step 2: Extract text content
        const textContent = await extractText(fileBuffer, contentType);

        // Step 3: Index in Elasticsearch with tenant isolation
        await esClient.index({
          index: 'documents',
          id: `${tenantId}_${documentId}`,
          body: {
            tenantId,
            documentId,
            title,
            content: textContent,
            contentType,
            createdAt: new Date().toISOString(),
          },
        });

        // Step 4: Update document status in PostgreSQL
        await prisma.document.update({
          where: { id: documentId },
          data: { status: 'indexed' },
        });

        logger.info(`Document ${documentId} indexed successfully`);

        // Acknowledge the message
        channel.ack(msg);
      } catch (error) {
        logger.error(`Failed to process document ${documentId}:`, error);

        // Update status to failed
        try {
          await prisma.document.update({
            where: { id: documentId },
            data: { status: 'failed' },
          });
        } catch (dbError) {
          logger.error(`Failed to update document status:`, dbError);
        }

        // Negative acknowledge — don't requeue to avoid infinite loops
        channel.nack(msg, false, false);
      }
    },
    { noAck: false }
  );
}

/**
 * Extract text content from a file buffer based on content type.
 * For this prototype, we handle plain text natively.
 * PDF/DOCX extraction is simulated.
 */
async function extractText(buffer: Buffer, contentType: string): Promise<string> {
  switch (contentType) {
    case 'text/plain':
      return buffer.toString('utf-8');

    case 'application/pdf':
      try {
        const data = await pdfParse(buffer);
        return data.text;
      } catch (err) {
        logger.error('Error parsing PDF:', err);
        return '';
      }

    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      // Simulated DOCX extraction
      logger.info('Simulating DOCX text extraction');
      return buffer.toString('utf-8').replace(/[^\x20-\x7E\n\r\t]/g, ' ');

    default:
      // Fallback: treat as plain text
      return buffer.toString('utf-8');
  }
}
