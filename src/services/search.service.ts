import { esClient } from '../config/elasticsearch';
import { redis, CACHE_TTL } from '../config/redis';
import { storageService } from './storage.service';
import { logger } from '../config/logger';
import crypto from 'crypto';

export interface SearchResult {
  documentId: string;
  title: string;
  score: number;
  highlights: string[];
  presignedUrl: string;
}

export interface SearchResponse {
  query: string;
  tenantId: string;
  totalHits: number;
  results: SearchResult[];
  cached: boolean;
  took: number;
}

/**
 * Search documents with Redis caching and Elasticsearch.
 *
 * Flow:
 * 1. Check Redis cache using composite key (tenantId + query hash)
 * 2. On cache miss, query Elasticsearch with tenant isolation
 * 3. Cache results with short TTL
 * 4. Return docIds + presigned URLs
 */
export async function searchDocuments(
  tenantId: string,
  query: string,
  page: number = 1,
  pageSize: number = 10
): Promise<SearchResponse> {
  const startTime = Date.now();

  // Create a deterministic cache key from query
  const queryHash = crypto.createHash('md5').update(query.toLowerCase().trim()).digest('hex');
  const cacheKey = `search:${tenantId}:${queryHash}:${page}:${pageSize}`;

  // S1: Check Redis cache
  const cached = await redis.get(cacheKey);
  if (cached) {
    logger.debug(`Search cache hit for tenant ${tenantId}, query: "${query}"`);
    const parsed = JSON.parse(cached);
    return { ...parsed, cached: true, took: Date.now() - startTime };
  }

  // S2: Cache miss — query Elasticsearch with tenant isolation
  const from = (page - 1) * pageSize;

  const esResponse = await esClient.search({
    index: 'documents',
    from,
    size: pageSize,
    query: {
      bool: {
        must: [
          {
            multi_match: {
              query,
              fields: ['title^2', 'content'],
              type: 'best_fields',
              fuzziness: 'AUTO',
            },
          },
        ],
        filter: [
          { term: { tenantId } },
        ],
      },
    },
    highlight: {
      fields: {
        content: {
          fragment_size: 150,
          number_of_fragments: 3,
        },
        title: {},
      },
    },
  });

  const hits = esResponse.hits.hits;
  const totalHits = typeof esResponse.hits.total === 'object'
    ? esResponse.hits.total.value
    : esResponse.hits.total || 0;

  const results: SearchResult[] = hits.map((hit: any) => {
    const source = hit._source;
    const highlights: string[] = [];

    if (hit.highlight) {
      if (hit.highlight.content) highlights.push(...hit.highlight.content);
      if (hit.highlight.title) highlights.push(...hit.highlight.title);
    }

    return {
      documentId: source.documentId,
      title: source.title,
      score: hit._score || 0,
      highlights,
      presignedUrl: storageService.generatePresignedUrl(
        `${source.tenantId}/${source.documentId}`
      ),
    };
  });

  const response: SearchResponse = {
    query,
    tenantId,
    totalHits,
    results,
    cached: false,
    took: Date.now() - startTime,
  };

  // Cache results with short TTL
  await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(response));
  logger.debug(`Search results cached for tenant ${tenantId}, query: "${query}"`);

  return response;
}
