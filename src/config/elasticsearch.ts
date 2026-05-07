import { Client } from '@elastic/elasticsearch';
import { env } from './env';
import { logger } from './logger';

export const esClient = new Client({
  node: env.ELASTICSEARCH_URL,
});

const DOCUMENTS_INDEX = 'documents';

/**
 * Initialize the Elasticsearch index with proper mappings for multi-tenant document search.
 */
export async function initElasticsearch(): Promise<void> {
  try {
    const indexExists = await esClient.indices.exists({ index: DOCUMENTS_INDEX });

    if (!indexExists) {
      await esClient.indices.create({
        index: DOCUMENTS_INDEX,
        settings: {
          number_of_shards: 1,
          number_of_replicas: 0,
          analysis: {
            analyzer: {
              document_analyzer: {
                type: 'custom' as const,
                tokenizer: 'standard',
                filter: ['lowercase', 'stop', 'snowball'],
              },
            },
          },
        },
        mappings: {
          properties: {
            tenantId: { type: 'keyword' },
            documentId: { type: 'keyword' },
            title: {
              type: 'text',
              analyzer: 'document_analyzer',
              fields: { keyword: { type: 'keyword' } },
            },
            content: {
              type: 'text',
              analyzer: 'document_analyzer',
            },
            contentType: { type: 'keyword' },
            createdAt: { type: 'date' },
          },
        },
      });
      logger.info('Elasticsearch index "documents" created');
    } else {
      logger.info('Elasticsearch index "documents" already exists');
    }
  } catch (error) {
    logger.error('Failed to initialize Elasticsearch:', error);
    throw error;
  }
}
