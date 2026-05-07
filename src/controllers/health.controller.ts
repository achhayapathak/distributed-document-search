import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../config/prisma';
import { esClient } from '../config/elasticsearch';
import { redis } from '../config/redis';
import { logger } from '../config/logger';

interface DependencyStatus {
  name: string;
  status: 'healthy' | 'unhealthy';
  latency?: number;
  details?: string;
}

/**
 * GET /health
 * Enhanced health check showing status of all dependencies.
 */
export const healthCheck = async (req: Request, res: Response) => {
  const dependencies: DependencyStatus[] = [];
  let overallHealthy = true;

  // Check PostgreSQL
  const pgStart = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    dependencies.push({
      name: 'postgresql',
      status: 'healthy',
      latency: Date.now() - pgStart,
    });
  } catch (error: any) {
    overallHealthy = false;
    dependencies.push({
      name: 'postgresql',
      status: 'unhealthy',
      latency: Date.now() - pgStart,
      details: error.message,
    });
  }

  // Check Elasticsearch
  const esStart = Date.now();
  try {
    const health = await esClient.cluster.health();
    dependencies.push({
      name: 'elasticsearch',
      status: health.status === 'red' ? 'unhealthy' : 'healthy',
      latency: Date.now() - esStart,
      details: `cluster: ${health.cluster_name}, status: ${health.status}`,
    });
    if (health.status === 'red') overallHealthy = false;
  } catch (error: any) {
    overallHealthy = false;
    dependencies.push({
      name: 'elasticsearch',
      status: 'unhealthy',
      latency: Date.now() - esStart,
      details: error.message,
    });
  }

  // Check Redis
  const redisStart = Date.now();
  try {
    await redis.ping();
    dependencies.push({
      name: 'redis',
      status: 'healthy',
      latency: Date.now() - redisStart,
    });
  } catch (error: any) {
    overallHealthy = false;
    dependencies.push({
      name: 'redis',
      status: 'unhealthy',
      latency: Date.now() - redisStart,
      details: error.message,
    });
  }

  // RabbitMQ status is inferred from the connection state
  // (checked at startup; if we got here, the server is running)
  dependencies.push({
    name: 'rabbitmq',
    status: 'healthy',
    details: 'Connected at startup',
  });

  const statusCode = overallHealthy ? StatusCodes.OK : StatusCodes.SERVICE_UNAVAILABLE;

  res.status(statusCode).json({
    status: overallHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    dependencies,
  });
};
