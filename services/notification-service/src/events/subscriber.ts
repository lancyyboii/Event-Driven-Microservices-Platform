import { KafkaSubscriber } from '@platform/shared-events';
import { EventSubscriber, EventHandler, BaseEvent } from './types';
import { logger } from '@/utils/logger';

export interface SubscriberConfig {
  kafka: {
    brokers: string[];
    clientId: string;
    groupId: string;
    topics: string[];
  };
  consumer: {
    sessionTimeout: number;
    rebalanceTimeout: number;
    heartbeatInterval: number;
  };
  retries: {
    maxRetries: number;
    retryDelay: number;
    backoffMultiplier: number;
  };
}

export class NotificationEventSubscriber implements EventSubscriber {
  private subscriber: KafkaSubscriber;
  private isConnected = false;
  private handlers = new Map<string, EventHandler>();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 5000;

  constructor(private config: SubscriberConfig) {
    this.subscriber = new KafkaSubscriber({
      brokers: config.kafka.brokers,
      clientId: config.kafka.clientId,
      groupId: config.kafka.groupId,
      topics: config.kafka.topics,
      retryAttempts: config.retries.maxRetries,
      retryDelay: config.retries.retryDelay
    });
  }

  async initialize(): Promise<void> {
    try {
      await this.subscriber.connect();
      this.isConnected = true;
      this.reconnectAttempts = 0;
      
      logger.info('Event subscriber initialized successfully', {
        brokers: this.config.kafka.brokers,
        clientId: this.config.kafka.clientId,
        groupId: this.config.kafka.groupId
      });
    } catch (error) {
      logger.error('Failed to initialize event subscriber', { error });
      throw error;
    }
  }

  async subscribe<T extends BaseEvent>(
    eventType: string,
    handler: EventHandler<T>
  ): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Subscriber not connected');
    }

    try {
      // Store handler
      this.handlers.set(eventType, handler as EventHandler);

      // Subscribe using the shared library
      await this.subscriber.subscribe(eventType, async (event: T) => {
        try {
          logger.info('Processing event', {
            eventId: event.id,
            eventType: event.type,
            correlationId: event.correlationId,
            userId: event.userId
          });

          await handler.handle(event);

          logger.info('Event processed successfully', {
            eventId: event.id,
            eventType: event.type
          });
        } catch (error) {
          logger.error('Failed to process event', {
            eventType,
            eventId: event.id,
            error
          });
          throw error; // Let the shared library handle retries
        }
      });

      logger.info('Subscribed to event type', {
        eventType
      });

    } catch (error) {
      logger.error('Failed to subscribe to event type', {
        eventType,
        error
      });
      throw error;
    }
  }

  async unsubscribe(eventType: string): Promise<void> {
    try {
      await this.subscriber.unsubscribe(eventType);
      this.handlers.delete(eventType);

      logger.info('Unsubscribed from event type', {
        eventType
      });

    } catch (error) {
      logger.error('Failed to unsubscribe from event type', {
        eventType,
        error
      });
      throw error;
    }
  }

  async start(): Promise<void> {
    if (!this.isConnected) {
      await this.initialize();
    }
    
    logger.info('Event subscriber started');
  }

  async stop(): Promise<void> {
    try {
      await this.subscriber.close();
      this.isConnected = false;
      this.handlers.clear();
      
      logger.info('Event subscriber stopped');
    } catch (error) {
      logger.error('Failed to stop event subscriber', { error });
      throw error;
    }
  }

  isHealthy(): boolean {
    return this.isConnected;
  }

  getStats(): {
    isConnected: boolean;
    reconnectAttempts: number;
    subscribedEventTypes: string[];
    activeConsumers: number;
  } {
    return {
      isConnected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      subscribedEventTypes: Array.from(this.handlers.keys()),
      activeConsumers: this.handlers.size
    };
  }
}