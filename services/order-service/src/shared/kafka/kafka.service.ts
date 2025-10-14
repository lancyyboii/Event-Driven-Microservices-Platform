import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, KafkaMessage } from 'kafkajs';
import { LoggerService } from '../logger/logger.service';
import { MetricsService } from '../metrics/metrics.service';

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private kafka: Kafka;
  private producer: Producer;
  private consumers: Map<string, Consumer> = new Map();

  constructor(
    private configService: ConfigService,
    private logger: LoggerService,
    private metricsService: MetricsService,
  ) {
    this.kafka = new Kafka({
      clientId: this.configService.get('kafka.clientId'),
      brokers: this.configService.get('kafka.brokers'),
      ssl: this.configService.get('kafka.ssl'),
      sasl: this.configService.get('kafka.sasl'),
      retry: {
        initialRetryTime: 100,
        retries: this.configService.get('kafka.retryAttempts'),
      },
      connectionTimeout: this.configService.get('kafka.connectionTimeout'),
      requestTimeout: this.configService.get('kafka.requestTimeout'),
    });

    this.producer = this.kafka.producer({
      maxInFlightRequests: 1,
      idempotent: true,
      transactionTimeout: 30000,
    });
  }

  async onModuleInit() {
    try {
      await this.producer.connect();
      this.logger.log('Kafka producer connected successfully', 'KafkaService');
    } catch (error) {
      this.logger.error('Failed to connect Kafka producer', error.stack, 'KafkaService');
      throw error;
    }
  }

  async onModuleDestroy() {
    try {
      // Disconnect all consumers
      for (const [groupId, consumer] of this.consumers) {
        await consumer.disconnect();
        this.logger.log(`Kafka consumer ${groupId} disconnected`, 'KafkaService');
      }

      // Disconnect producer
      await this.producer.disconnect();
      this.logger.log('Kafka producer disconnected', 'KafkaService');
    } catch (error) {
      this.logger.error('Error disconnecting Kafka', error.stack, 'KafkaService');
    }
  }

  async publishEvent(topic: string, event: any, key?: string): Promise<void> {
    try {
      const message = {
        key: key || event.aggregateId || event.id,
        value: JSON.stringify({
          ...event,
          timestamp: new Date().toISOString(),
          service: 'order-service',
        }),
        headers: {
          'content-type': 'application/json',
          'event-type': event.type || event.eventType,
          'correlation-id': event.correlationId || '',
        },
      };

      await this.producer.send({
        topic,
        messages: [message],
      });

      this.metricsService.recordEventPublished(event.type || event.eventType, topic);
      this.logger.logEvent('Event published', { topic, eventType: event.type, key: message.key });
    } catch (error) {
      this.logger.error(`Failed to publish event to topic ${topic}`, error.stack, 'KafkaService');
      throw error;
    }
  }

  async publishEvents(topic: string, events: any[]): Promise<void> {
    try {
      const messages = events.map(event => ({
        key: event.aggregateId || event.id,
        value: JSON.stringify({
          ...event,
          timestamp: new Date().toISOString(),
          service: 'order-service',
        }),
        headers: {
          'content-type': 'application/json',
          'event-type': event.type || event.eventType,
          'correlation-id': event.correlationId || '',
        },
      }));

      await this.producer.send({
        topic,
        messages,
      });

      events.forEach(event => {
        this.metricsService.recordEventPublished(event.type || event.eventType, topic);
      });

      this.logger.logEvent('Batch events published', { topic, count: events.length });
    } catch (error) {
      this.logger.error(`Failed to publish batch events to topic ${topic}`, error.stack, 'KafkaService');
      throw error;
    }
  }

  async subscribe(
    topic: string,
    groupId: string,
    handler: (message: KafkaMessage) => Promise<void>,
  ): Promise<void> {
    try {
      const consumer = this.kafka.consumer({ groupId });
      await consumer.connect();
      await consumer.subscribe({ topic, fromBeginning: false });

      await consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
          try {
            this.logger.log(
              `Processing message from topic ${topic}, partition ${partition}`,
              'KafkaService',
            );
            await handler(message);
          } catch (error) {
            this.logger.error(
              `Error processing message from topic ${topic}`,
              error.stack,
              'KafkaService',
            );
            // Implement dead letter queue logic here if needed
          }
        },
      });

      this.consumers.set(groupId, consumer);
      this.logger.log(`Subscribed to topic ${topic} with group ${groupId}`, 'KafkaService');
    } catch (error) {
      this.logger.error(`Failed to subscribe to topic ${topic}`, error.stack, 'KafkaService');
      throw error;
    }
  }

  async createTopics(topics: string[]): Promise<void> {
    try {
      const admin = this.kafka.admin();
      await admin.connect();

      const existingTopics = await admin.listTopics();
      const topicsToCreate = topics.filter(topic => !existingTopics.includes(topic));

      if (topicsToCreate.length > 0) {
        await admin.createTopics({
          topics: topicsToCreate.map(topic => ({
            topic,
            numPartitions: 3,
            replicationFactor: 1,
          })),
        });

        this.logger.log(`Created topics: ${topicsToCreate.join(', ')}`, 'KafkaService');
      }

      await admin.disconnect();
    } catch (error) {
      this.logger.error('Failed to create topics', error.stack, 'KafkaService');
      throw error;
    }
  }

  // Transaction support for saga patterns
  async executeTransaction(callback: (producer: Producer) => Promise<void>): Promise<void> {
    const transaction = await this.producer.transaction();

    try {
      await callback(transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.abort();
      throw error;
    }
  }
}