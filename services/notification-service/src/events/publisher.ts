import { EventPublisher, BaseEvent } from './types';
import { logger } from '@/utils/logger';
import { 
  KafkaPublisher, 
  PublisherConfig as SharedPublisherConfig,
  DomainEvent,
  createNotificationEvent,
  NotificationEventType,
  NotificationEventData
} from '@platform/shared-events';

export interface PublisherConfig {
  kafka: {
    brokers: string[];
    clientId: string;
    topic: string;
  };
  retries: {
    maxRetries: number;
    retryDelay: number;
  };
}

export class NotificationEventPublisher implements EventPublisher {
  private publisher: KafkaPublisher;
  private isInitialized = false;

  constructor(private config: PublisherConfig) {
    const sharedConfig: SharedPublisherConfig = {
      brokers: config.kafka.brokers,
      clientId: config.kafka.clientId,
      retries: config.retries.maxRetries,
      retryDelayMs: config.retries.retryDelay,
      batchSize: 100,
      compression: 'snappy' as const
    };

    this.publisher = new KafkaPublisher(sharedConfig, logger);
  }

  async initialize(): Promise<void> {
    try {
      await this.publisher.connect();
      this.isInitialized = true;
      
      logger.info('Notification event publisher initialized successfully', {
        brokers: this.config.kafka.brokers,
        clientId: this.config.kafka.clientId,
        topic: this.config.kafka.topic
      });
    } catch (error) {
      logger.error('Failed to initialize notification event publisher', { error });
      throw error;
    }
  }

  async publish(event: BaseEvent): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('Publisher not initialized');
    }

    try {
      // Convert BaseEvent to DomainEvent format
      const domainEvent: DomainEvent = {
        id: event.id,
        type: event.type,
        source: 'notification-service',
        subject: event.aggregateId || event.id,
        data: event.data,
        metadata: {
          ...event.metadata,
          correlationId: event.correlationId,
          userId: event.userId,
          timestamp: event.timestamp
        },
        timestamp: new Date(event.timestamp),
        version: event.version || '1.0'
      };

      await this.publisher.publishEvent(this.config.kafka.topic, domainEvent);
      
      logger.debug('Event published successfully', {
        eventId: event.id,
        eventType: event.type,
        topic: this.config.kafka.topic
      });
    } catch (error) {
      logger.error('Failed to publish event', {
        eventId: event.id,
        eventType: event.type,
        error
      });
      throw error;
    }
  }

  async publishBatch(events: BaseEvent[]): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('Publisher not initialized');
    }

    try {
      const domainEvents: DomainEvent[] = events.map(event => ({
        id: event.id,
        type: event.type,
        source: 'notification-service',
        subject: event.aggregateId || event.id,
        data: event.data,
        metadata: {
          ...event.metadata,
          correlationId: event.correlationId,
          userId: event.userId,
          timestamp: event.timestamp
        },
        timestamp: new Date(event.timestamp),
        version: event.version || '1.0'
      }));

      await this.publisher.publishEvents(this.config.kafka.topic, domainEvents);
      
      logger.debug('Event batch published successfully', {
        eventCount: events.length,
        topic: this.config.kafka.topic
      });
    } catch (error) {
      logger.error('Failed to publish event batch', {
        eventCount: events.length,
        error
      });
      throw error;
    }
  }

  async close(): Promise<void> {
    try {
      await this.publisher.close();
      this.isInitialized = false;
      logger.info('Notification event publisher closed successfully');
    } catch (error) {
      logger.error('Failed to close notification event publisher', { error });
      throw error;
    }
  }

  createEvent<T extends BaseEvent>(
    type: T['type'],
    data: T['data'],
    options: {
      correlationId?: string;
      userId?: string;
      metadata?: Record<string, any>;
      aggregateId?: string;
    } = {}
  ): T {
    const event = {
      id: require('uuid').v4(),
      type,
      data,
      timestamp: Date.now(),
      version: '1.0',
      correlationId: options.correlationId,
      userId: options.userId,
      aggregateId: options.aggregateId,
      metadata: options.metadata || {}
    } as T;

    return event;
  }

  // Helper method to create notification-specific events using shared library
  createNotificationEvent(
    eventType: NotificationEventType,
    data: NotificationEventData,
    options: {
      correlationId?: string;
      userId?: string;
      metadata?: Record<string, any>;
    } = {}
  ) {
    return createNotificationEvent(
      eventType,
      'notification-service',
      options.userId || 'system',
      data,
      options.correlationId,
      options.metadata
    );
  }

  isHealthy(): boolean {
    return this.isInitialized;
  }

  getStats(): {
    isConnected: boolean;
    topic: string;
  } {
    return {
      isConnected: this.isInitialized,
      topic: this.config.kafka.topic
    };
  }
}