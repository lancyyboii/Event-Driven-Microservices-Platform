import { logger } from '@/utils/logger';
import { NotificationEventPublisher } from './publisher';
import { NotificationEventSubscriber } from './subscriber';
import { 
  UserEventHandler,
  OrderEventHandler,
  PaymentEventHandler,
  InventoryEventHandler,
  SecurityEventHandler,
  SystemEventHandler
} from './handlers';
import { 
  DomainEvent,
  EventHandler,
  EventPublisher,
  EventSubscriber
} from './types';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class EventService {
  private publisher: EventPublisher;
  private subscriber: EventSubscriber;
  private handlers: Map<string, EventHandler>;
  private isInitialized = false;

  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {
    this.handlers = new Map();
    this.initializeHandlers();
  }

  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Event Service');

      // Initialize publisher
      this.publisher = new NotificationEventPublisher({
        brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
        clientId: process.env.KAFKA_CLIENT_ID || 'notification-service',
        topic: process.env.KAFKA_TOPIC || 'notifications',
        retryAttempts: parseInt(process.env.KAFKA_RETRY_ATTEMPTS || '3'),
        retryDelay: parseInt(process.env.KAFKA_RETRY_DELAY || '1000')
      });

      await this.publisher.connect();

      // Initialize subscriber
      this.subscriber = new NotificationEventSubscriber({
        kafka: {
          brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
          clientId: process.env.KAFKA_CLIENT_ID || 'notification-service',
          groupId: process.env.KAFKA_GROUP_ID || 'notification-service-group',
          topics: (process.env.KAFKA_TOPICS || 'notifications,user-events,payment-events').split(',')
        },
        consumer: {
          sessionTimeout: parseInt(process.env.KAFKA_SESSION_TIMEOUT || '30000'),
          rebalanceTimeout: parseInt(process.env.KAFKA_REBALANCE_TIMEOUT || '60000'),
          heartbeatInterval: parseInt(process.env.KAFKA_HEARTBEAT_INTERVAL || '3000')
        },
        retries: {
          maxRetries: parseInt(process.env.KAFKA_RETRY_ATTEMPTS || '3'),
          retryDelay: parseInt(process.env.KAFKA_RETRY_DELAY || '1000'),
          backoffMultiplier: parseFloat(process.env.KAFKA_BACKOFF_MULTIPLIER || '2')
        }
      });

      await this.subscriber.initialize();

      // Subscribe to events
      await this.subscribeToEvents();

      this.isInitialized = true;
      logger.info('Event Service initialized successfully');

    } catch (error) {
      logger.error('Failed to initialize Event Service', { error });
      throw error;
    }
  }

  async publish(event: DomainEvent): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('Event Service not initialized');
    }

    try {
      await this.publisher.publish(event);
      logger.info('Event published successfully', {
        eventId: event.id,
        eventType: event.type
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

  async publishBatch(events: DomainEvent[]): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('Event Service not initialized');
    }

    try {
      await this.publisher.publishBatch(events);
      logger.info('Events published successfully', {
        eventCount: events.length,
        eventTypes: events.map(e => e.type)
      });
    } catch (error) {
      logger.error('Failed to publish events', {
        eventCount: events.length,
        error
      });
      throw error;
    }
  }

  async getHealth(): Promise<{
    publisher: any;
    subscriber: any;
    handlers: number;
  }> {
    return {
      publisher: this.publisher ? await this.publisher.getHealth() : null,
      subscriber: this.subscriber ? await this.subscriber.getHealth() : null,
      handlers: this.handlers.size
    };
  }

  async getStatistics(): Promise<{
    publisher: any;
    subscriber: any;
    handlers: string[];
  }> {
    return {
      publisher: this.publisher ? await this.publisher.getStatistics() : null,
      subscriber: this.subscriber ? await this.subscriber.getStatistics() : null,
      handlers: Array.from(this.handlers.keys())
    };
  }

  async shutdown(): Promise<void> {
    try {
      logger.info('Shutting down Event Service');

      if (this.subscriber) {
        await this.subscriber.shutdown();
      }

      if (this.publisher) {
        await this.publisher.shutdown();
      }

      this.isInitialized = false;
      logger.info('Event Service shut down successfully');

    } catch (error) {
      logger.error('Failed to shutdown Event Service', { error });
      throw error;
    }
  }

  private initializeHandlers(): void {
    // User events
    const userHandler = new UserEventHandler(
      this.notificationService,
      this.templateService,
      this.userPreferencesModel,
      this.queueManager
    );
    this.handlers.set('user.created', userHandler);
    this.handlers.set('user.updated', userHandler);
    this.handlers.set('user.deleted', userHandler);

    // Order events
    const orderHandler = new OrderEventHandler(
      this.notificationService,
      this.templateService,
      this.userPreferencesModel,
      this.queueManager
    );
    this.handlers.set('order.created', orderHandler);
    this.handlers.set('order.updated', orderHandler);
    this.handlers.set('order.cancelled', orderHandler);
    this.handlers.set('order.shipped', orderHandler);
    this.handlers.set('order.delivered', orderHandler);

    // Payment events
    const paymentHandler = new PaymentEventHandler(
      this.notificationService,
      this.templateService,
      this.userPreferencesModel,
      this.queueManager
    );
    this.handlers.set('payment.processed', paymentHandler);
    this.handlers.set('payment.refunded', paymentHandler);

    // Inventory events
    const inventoryHandler = new InventoryEventHandler(
      this.notificationService,
      this.templateService,
      this.userPreferencesModel,
      this.queueManager
    );
    this.handlers.set('inventory.low_stock', inventoryHandler);
    this.handlers.set('inventory.out_of_stock', inventoryHandler);

    // Security events
    const securityHandler = new SecurityEventHandler(
      this.notificationService,
      this.templateService,
      this.userPreferencesModel,
      this.queueManager
    );
    this.handlers.set('security.alert', securityHandler);
    this.handlers.set('security.password_reset_requested', securityHandler);

    // System events
    const systemHandler = new SystemEventHandler(
      this.notificationService,
      this.templateService,
      this.userPreferencesModel,
      this.queueManager
    );
    this.handlers.set('system.maintenance', systemHandler);
    this.handlers.set('system.error', systemHandler);

    logger.info('Event handlers initialized', {
      handlerCount: this.handlers.size,
      eventTypes: Array.from(this.handlers.keys())
    });
  }

  private async subscribeToEvents(): Promise<void> {
    try {
      // Subscribe to all event types that we have handlers for
      const eventTypes = Array.from(this.handlers.keys());
      
      for (const eventType of eventTypes) {
        await this.subscriber.subscribe(eventType, async (event: DomainEvent) => {
          await this.handleEvent(event);
        });
      }

      logger.info('Subscribed to events', { eventTypes });

    } catch (error) {
      logger.error('Failed to subscribe to events', { error });
      throw error;
    }
  }

  private async handleEvent(event: DomainEvent): Promise<void> {
    const handler = this.handlers.get(event.type);
    
    if (!handler) {
      logger.warn('No handler found for event type', {
        eventId: event.id,
        eventType: event.type
      });
      return;
    }

    try {
      logger.info('Handling event', {
        eventId: event.id,
        eventType: event.type,
        timestamp: event.timestamp
      });

      await handler.handle(event);

      logger.info('Event handled successfully', {
        eventId: event.id,
        eventType: event.type
      });

    } catch (error) {
      logger.error('Failed to handle event', {
        eventId: event.id,
        eventType: event.type,
        error
      });

      // Optionally, you could implement dead letter queue logic here
      // or retry mechanisms specific to your requirements
      throw error;
    }
  }

  // Utility method to create events with proper metadata
  createEvent<T extends DomainEvent>(
    type: T['type'],
    data: T['data'],
    options?: {
      aggregateId?: string;
      aggregateType?: string;
      version?: number;
      correlationId?: string;
      causationId?: string;
      userId?: string;
    }
  ): T {
    return {
      id: this.generateEventId(),
      type,
      data,
      timestamp: new Date().toISOString(),
      version: options?.version || 1,
      aggregateId: options?.aggregateId,
      aggregateType: options?.aggregateType,
      correlationId: options?.correlationId,
      causationId: options?.causationId,
      userId: options?.userId,
      metadata: {
        source: 'notification-service',
        environment: process.env.NODE_ENV || 'development'
      }
    } as T;
  }

  private generateEventId(): string {
    return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}