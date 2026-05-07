import amqplib from 'amqplib';
import { env } from './env';
import { logger } from './logger';

let connection: amqplib.ChannelModel | null = null;
let channel: amqplib.Channel | null = null;

export const DOCUMENT_QUEUE = 'document-processing';

/**
 * Connect to RabbitMQ and create a channel with the document processing queue.
 */
export async function connectRabbitMQ(): Promise<amqplib.Channel> {
  try {
    connection = await amqplib.connect(env.RABBITMQ_URL);
    channel = await connection.createChannel();

    // Ensure the queue exists
    await channel.assertQueue(DOCUMENT_QUEUE, {
      durable: true,
    });

    // Prefetch 1 message at a time for fair dispatching
    await channel.prefetch(1);

    logger.info('RabbitMQ connected and queue asserted');

    connection.on('error', (err) => {
      logger.error('RabbitMQ connection error:', err);
    });

    connection.on('close', () => {
      logger.warn('RabbitMQ connection closed');
    });

    return channel;
  } catch (error) {
    logger.error('Failed to connect to RabbitMQ:', error);
    throw error;
  }
}

/**
 * Get the current RabbitMQ channel. Must call connectRabbitMQ() first.
 */
export function getRabbitChannel(): amqplib.Channel {
  if (!channel) {
    throw new Error('RabbitMQ channel not initialized. Call connectRabbitMQ() first.');
  }
  return channel;
}

/**
 * Publish a message to the document processing queue.
 */
export async function publishToQueue(message: object): Promise<void> {
  const ch = getRabbitChannel();
  ch.sendToQueue(DOCUMENT_QUEUE, Buffer.from(JSON.stringify(message)), {
    persistent: true,
  });
  logger.debug(`Published message to ${DOCUMENT_QUEUE}`);
}

/**
 * Gracefully close the RabbitMQ connection.
 */
export async function closeRabbitMQ(): Promise<void> {
  try {
    if (channel) await channel.close();
    if (connection) await connection.close();
    logger.info('RabbitMQ connection closed gracefully');
  } catch (error) {
    logger.error('Error closing RabbitMQ:', error);
  }
}
