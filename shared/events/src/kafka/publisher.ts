import { Kafka, Producer, ProducerRecord, Message } from 'kafkajs';
import { SchemaRegistry } from '@kafkajs/confluent-schema-registry';
import { DomainEvent, EventPublisher } from '../types';
import { createLogger } from '../utils/logger';
import { createTracer } from '../utils/tracing';

const logger = createLogger('KafkaEventPublisher');
const tracer = createTracer('kafka-publisher');

export interface KafkaPublisherConfig {
  brokers: string[];
  clientId: string;
  schemaRegistryUrl: string;
  retries?: number;
  retryDelayMs?: number;
  batchSize?: number;
}

export class KafkaEventPublisher implements EventPublisher {
  private kafka: Kafka;
  private producer: Producer;
  private schemaRegistry: SchemaRegistry;
  private isConnected = false;

  constructor(config: KafkaPublisherConfig) {
    this.kafka = new Kafka({
      clientId: config.clientId,
      brokers: config.brokers,
      retry: {
        retries: config.retries || 3,
        initialRetryTime: config.retryDelayMs || 300,
        maxRetryTime: 30000,
      },
    });

    this.producer = this.kafka.producer({
      maxInFlightRequests: 1,
      idempotent: true,
    });

    this.schemaRegistry = new SchemaRegistry({
      host: config.schemaRegistryUrl,
    });
  }

  async connect(): Promise<void> {
    if (this.isConnected) return;

    const span = tracer.startSpan('kafka-publisher-connect');
    
    try {
      await this.producer.connect();
      this.isConnected = true;
      logger.info('Kafka producer connected successfully');
      span.setTag('success', true);
    } catch (error) {
      logger.error('Failed to connect Kafka producer', error);
      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      span.finish();
    }
  }

  async disconnect(): Promise<void> {
    if (!this.isConnected) return;

    const span = tracer.startSpan('kafka-publisher-disconnect');
    
    try {
      await this.producer.disconnect();
      this.isConnected = false;
      logger.info('Kafka producer disconnected successfully');
      span.setTag('success', true);
    } catch (error) {
      logger.error('Failed to disconnect Kafka producer', error);
      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      span.finish();
    }
  }

  async publish(event: DomainEvent): Promise<void> {
    const spanOptions: any = {};
    if (event.metadata.spanId) {
      // Note: In a real implementation, you would need to reconstruct the span context
      // from the spanId. For now, we'll omit the childOf to avoid type errors.
    }
    const span = tracer.startSpan('kafka-publish-event', spanOptions);

    span.setTag('event.type', event.eventType);
    span.setTag('event.aggregateId', event.aggregateId);
    span.setTag('event.correlationId', event.correlationId);

    try {
      if (!this.isConnected) {
        await this.connect();
      }

      const topic = this.getTopicForEvent(event.eventType);
      const message = await this.serializeEvent(event);

      const record: ProducerRecord = {
        topic,
        messages: [message],
      };

      await this.producer.send(record);

      logger.info('Event published successfully', {
        eventType: event.eventType,
        eventId: event.eventId,
        aggregateId: event.aggregateId,
        topic,
      });

      span.setTag('success', true);
      span.setTag('topic', topic);
    } catch (error) {
      logger.error('Failed to publish event', {
        eventType: event.eventType,
        eventId: event.eventId,
        error: error instanceof Error ? error.message : String(error),
      });

      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      span.finish();
    }
  }

  async publishBatch(events: DomainEvent[]): Promise<void> {
    const span = tracer.startSpan('kafka-publish-batch');
    span.setTag('batch.size', events.length);

    try {
      if (!this.isConnected) {
        await this.connect();
      }

      // Group events by topic
      const eventsByTopic = new Map<string, DomainEvent[]>();
      
      for (const event of events) {
        const topic = this.getTopicForEvent(event.eventType);
        if (!eventsByTopic.has(topic)) {
          eventsByTopic.set(topic, []);
        }
        eventsByTopic.get(topic)!.push(event);
      }

      // Send events for each topic
      const promises: Promise<void>[] = [];
      
      for (const [topic, topicEvents] of eventsByTopic) {
        const messages = await Promise.all(
          topicEvents.map(event => this.serializeEvent(event))
        );

        const record: ProducerRecord = {
          topic,
          messages,
        };

        promises.push(this.producer.send(record).then(() => {}));
      }

      await Promise.all(promises);

      logger.info('Event batch published successfully', {
        batchSize: events.length,
        topics: Array.from(eventsByTopic.keys()),
      });

      span.setTag('success', true);
      span.setTag('topics', Array.from(eventsByTopic.keys()).join(','));
    } catch (error) {
      logger.error('Failed to publish event batch', {
        batchSize: events.length,
        error: error instanceof Error ? error.message : String(error),
      });

      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      span.finish();
    }
  }

  private async serializeEvent(event: DomainEvent): Promise<Message> {
    const schemaName = this.getSchemaNameForEvent(event.eventType);
    
    try {
      // Get the latest schema ID for the schema name
      const schemaId = await this.schemaRegistry.getLatestSchemaId(schemaName);
      const value = await this.schemaRegistry.encode(schemaId, event);
      
      return {
        key: event.aggregateId,
        value,
        headers: {
          eventType: event.eventType,
          eventId: event.eventId,
          correlationId: event.correlationId || '',
          causationId: event.causationId || '',
          traceId: event.metadata.traceId || '',
          spanId: event.metadata.spanId || '',
          source: event.metadata.source,
          version: event.metadata.version,
        },
        timestamp: event.timestamp.toString(),
      };
    } catch (error) {
      logger.error('Failed to serialize event', {
        eventType: event.eventType,
        eventId: event.eventId,
        schemaName,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private getTopicForEvent(eventType: string): string {
    // Map event types to topics
    const topicMap: Record<string, string> = {
      // User events
      'USER_CREATED': 'user-events',
      'USER_UPDATED': 'user-events',
      'USER_DELETED': 'user-events',
      'USER_ACTIVATED': 'user-events',
      'USER_DEACTIVATED': 'user-events',
      'USER_LOGIN': 'user-events',
      'USER_LOGOUT': 'user-events',
      'USER_PASSWORD_CHANGED': 'user-events',
      'USER_PROFILE_UPDATED': 'user-events',

      // Order events
      'ORDER_CREATED': 'order-events',
      'ORDER_UPDATED': 'order-events',
      'ORDER_CANCELLED': 'order-events',
      'ORDER_CONFIRMED': 'order-events',
      'ORDER_SHIPPED': 'order-events',
      'ORDER_DELIVERED': 'order-events',
      'ORDER_PAYMENT_PENDING': 'order-events',
      'ORDER_PAYMENT_COMPLETED': 'order-events',
      'ORDER_PAYMENT_FAILED': 'order-events',
      'ORDER_REFUNDED': 'order-events',
      'ORDER_ITEM_ADDED': 'order-events',
      'ORDER_ITEM_REMOVED': 'order-events',
      'ORDER_ITEM_UPDATED': 'order-events',

      // Product events
      'PRODUCT_CREATED': 'product-events',
      'PRODUCT_UPDATED': 'product-events',
      'PRODUCT_DELETED': 'product-events',
      'PRODUCT_ACTIVATED': 'product-events',
      'PRODUCT_DEACTIVATED': 'product-events',
      'PRODUCT_PRICE_CHANGED': 'product-events',
      'PRODUCT_INVENTORY_UPDATED': 'product-events',
      'PRODUCT_VIEWED': 'product-events',
      'PRODUCT_PURCHASED': 'product-events',
      'INVENTORY_RESERVED': 'product-events',
      'INVENTORY_RELEASED': 'product-events',
      'INVENTORY_RESTOCKED': 'product-events',

      // Payment events
      'PAYMENT_CREATED': 'payment-events',
      'PAYMENT_PENDING': 'payment-events',
      'PAYMENT_COMPLETED': 'payment-events',
      'PAYMENT_FAILED': 'payment-events',
      'PAYMENT_REFUNDED': 'payment-events',
      'PAYMENT_CANCELLED': 'payment-events',
      'PAYMENT_DISPUTED': 'payment-events',
      'PAYMENT_DISPUTE_RESOLVED': 'payment-events',
    };

    return topicMap[eventType] || 'unknown-events';
  }

  private getSchemaNameForEvent(eventType: string): string {
    // Map event types to schema names
    if (eventType.startsWith('USER_')) return 'user-event';
    if (eventType.startsWith('ORDER_')) return 'order-event';
    if (eventType.startsWith('PRODUCT_') || eventType.startsWith('INVENTORY_')) return 'product-event';
    if (eventType.startsWith('PAYMENT_')) return 'payment-event';
    
    throw new Error(`Unknown event type: ${eventType}`);
  }
}