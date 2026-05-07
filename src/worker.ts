import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { initElasticsearch } from './config/elasticsearch';
import { redis } from './config/redis';
import { connectRabbitMQ, closeRabbitMQ } from './config/rabbitmq';
import { startWorker } from './services/worker.service';

async function bootstrap() {
  try {
    // Connect to all external services
    logger.info('Connecting to PostgreSQL...');
    await prisma.$connect();
    logger.info('PostgreSQL connected');

    logger.info('Initializing Elasticsearch...');
    await initElasticsearch();
    logger.info('Elasticsearch initialized');

    logger.info('Connecting to Redis...');
    await redis.connect();
    logger.info('Redis connected');

    logger.info('Connecting to RabbitMQ...');
    await connectRabbitMQ();
    logger.info('RabbitMQ connected');

    // Start background worker
    logger.info('Starting background worker standalone...');
    await startWorker();
    logger.info('Standalone background worker started');

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received. Starting graceful shutdown...`);

      try {
        await prisma.$disconnect();
        logger.info('PostgreSQL disconnected');
      } catch (e) {
        logger.error('Error disconnecting PostgreSQL:', e);
      }

      try {
        await redis.quit();
        logger.info('Redis disconnected');
      } catch (e) {
        logger.error('Error disconnecting Redis:', e);
      }

      try {
        await closeRabbitMQ();
        logger.info('RabbitMQ disconnected');
      } catch (e) {
        logger.error('Error disconnecting RabbitMQ:', e);
      }

      logger.info('All connections closed. Exiting.');
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      shutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled Rejection:', reason);
      shutdown('unhandledRejection');
    });
  } catch (error) {
    logger.error('Failed to start worker:', error);
    process.exit(1);
  }
}

bootstrap();
