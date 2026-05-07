import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { logger } from './logger';
import { env } from './env';

// Prisma 7 requires a driver adapter for direct database connections
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma = new PrismaClient({
  adapter,
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'event', level: 'error' },
  ],
});

prisma.$on('query', (e) => {
  logger.debug(`Query: ${e.query} — ${e.duration}ms`);
});

prisma.$on('error', (e) => {
  logger.error(`Prisma error: ${e.message}`);
});
