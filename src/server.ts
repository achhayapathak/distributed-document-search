import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { initElasticsearch } from './config/elasticsearch';
import { redis } from './config/redis';
import { connectRabbitMQ, closeRabbitMQ } from './config/rabbitmq';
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

    // Start HTTP server
    const server = app.listen(env.PORT, () => {
      logger.info(`Server is listening on port ${env.PORT} in ${env.NODE_ENV} mode`);
      logger.info(`Health check: http://localhost:${env.PORT}/health`);
    });

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received. Starting graceful shutdown...`);

      server.close(async () => {
        logger.info('HTTP server closed');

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
      });

      // Force shutdown after 10 seconds
      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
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
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

bootstrap();
