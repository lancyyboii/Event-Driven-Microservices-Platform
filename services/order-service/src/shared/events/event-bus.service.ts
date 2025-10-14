import { Injectable } from '@nestjs/common';
import { EventBus as NestEventBus } from '@nestjs/cqrs';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LoggerService } from '../logger/logger.service';
import { KafkaService } from '../kafka/kafka.service';
import { ConfigService } from '@nestjs/config';
import { KafkaPublisher, KafkaSubscriber } from '@platform/shared-events';

export interface DomainEvent {
  aggregateId: string;
  eventType: string;
  eventData: any;
  version: number;
  timestamp: Date;
  correlationId?: string;
  causationId?: string;
}

@Injectable()
export class EventBusService {
  private sharedPublisher: KafkaPublisher;
  private sharedSubscriber: KafkaSubscriber;

  constructor(
    private nestEventBus: NestEventBus,
    private eventEmitter: EventEmitter2,
    private kafkaService: KafkaService,
    private logger: LoggerService,
    private configService: ConfigService,
  ) {
    // Initialize shared events publisher and subscriber
    const kafkaConfig = {
      brokers: this.configService.get('kafka.options.client.brokers'),
      clientId: this.configService.get('kafka.options.client.clientId'),
      topic: this.configService.get('kafka.defaultTopic') || 'order-events',
      retryAttempts: this.configService.get('kafka.options.client.retry.retries') || 3,
      retryDelay: this.configService.get('kafka.options.client.retry.initialRetryTime') || 1000,
      backoffMultiplier: this.configService.get('kafka.options.client.retry.multiplier') || 2,
    };

    this.sharedPublisher = new KafkaPublisher(kafkaConfig);
    
    const subscriberConfig = {
      ...kafkaConfig,
      groupId: this.configService.get('kafka.options.consumer.groupId'),
      topics: ['order-events', 'payment-events', 'inventory-events'],
      sessionTimeout: this.configService.get('kafka.options.consumer.sessionTimeout') || 30000,
      rebalanceTimeout: this.configService.get('kafka.options.consumer.rebalanceTimeout') || 60000,
      heartbeatInterval: this.configService.get('kafka.options.consumer.heartbeatInterval') || 3000,
    };

    this.sharedSubscriber = new KafkaSubscriber(subscriberConfig);
  }

  // Initialize shared events components
  async initializeSharedEvents(): Promise<void> {
    try {
      await this.sharedPublisher.initialize();
      await this.sharedSubscriber.initialize();
      this.logger.log('Shared events components initialized successfully', 'EventBusService');
    } catch (error) {
      this.logger.error('Failed to initialize shared events components', error.stack, 'EventBusService');
      throw error;
    }
  }

  // Cleanup shared events components
  async cleanupSharedEvents(): Promise<void> {
    try {
      await this.sharedPublisher.disconnect();
      await this.sharedSubscriber.disconnect();
      this.logger.log('Shared events components cleaned up successfully', 'EventBusService');
    } catch (error) {
      this.logger.error('Failed to cleanup shared events components', error.stack, 'EventBusService');
    }
  }

  // Publish domain event internally (CQRS)
  async publishDomainEvent(event: DomainEvent): Promise<void> {
    try {
      // Publish to internal event bus
      this.nestEventBus.publish(event);
      
      // Also emit for local event listeners
      this.eventEmitter.emit(event.eventType, event);

      this.logger.logEvent('Domain event published', {
        eventType: event.eventType,
        aggregateId: event.aggregateId,
        correlationId: event.correlationId,
      });
    } catch (error) {
      this.logger.error('Failed to publish domain event', error.stack, 'EventBusService');
      throw error;
    }
  }

  // Publish integration event to Kafka
  async publishIntegrationEvent(event: DomainEvent, topic?: string): Promise<void> {
    try {
      const targetTopic = topic || this.getTopicForEvent(event.eventType);
      
      // Use shared events publisher
      await this.sharedPublisher.publish({
        ...event,
        service: 'order-service',
        publishedAt: new Date().toISOString(),
      });

      this.logger.logEvent('Integration event published', {
        eventType: event.eventType,
        topic: targetTopic,
        aggregateId: event.aggregateId,
        correlationId: event.correlationId,
      });
    } catch (error) {
      this.logger.error('Failed to publish integration event', error.stack, 'EventBusService');
      throw error;
    }
  }

  // Publish both domain and integration events
  async publishEvent(event: DomainEvent, publishToKafka: boolean = true): Promise<void> {
    await this.publishDomainEvent(event);
    
    if (publishToKafka) {
      await this.publishIntegrationEvent(event);
    }
  }

  // Batch publish events
  async publishEvents(events: DomainEvent[], publishToKafka: boolean = true): Promise<void> {
    try {
      // Publish domain events
      for (const event of events) {
        await this.publishDomainEvent(event);
      }

      // Publish integration events in batch
      if (publishToKafka && events.length > 0) {
        const groupedEvents = this.groupEventsByTopic(events);
        
        for (const [topic, topicEvents] of groupedEvents) {
          await this.kafkaService.publishEvents(topic, topicEvents.map(event => ({
            ...event,
            service: 'order-service',
            publishedAt: new Date().toISOString(),
          })));
        }
      }

      this.logger.logEvent('Batch events published', {
        count: events.length,
        publishToKafka,
      });
    } catch (error) {
      this.logger.error('Failed to publish batch events', error.stack, 'EventBusService');
      throw error;
    }
  }

  // Subscribe to local events
  onEvent(eventType: string, handler: (event: DomainEvent) => Promise<void>): void {
    this.eventEmitter.on(eventType, async (event: DomainEvent) => {
      try {
        await handler(event);
      } catch (error) {
        this.logger.error(`Error handling event ${eventType}`, error.stack, 'EventBusService');
      }
    });
  }

  // Subscribe to Kafka events
  async subscribeToKafkaEvents(
    topic: string,
    groupId: string,
    handler: (event: any) => Promise<void>,
  ): Promise<void> {
    // Use shared events subscriber
    await this.sharedSubscriber.subscribe(topic, async (event) => {
      try {
        await handler(event);
      } catch (error) {
        this.logger.error(`Error handling Kafka event from topic ${topic}`, error.stack, 'EventBusService');
      }
    });
  }

  private getTopicForEvent(eventType: string): string {
    const topics = this.configService.get('kafka.topics');
    
    // Map event types to topics
    if (eventType.startsWith('Order')) {
      return topics.orderEvents;
    } else if (eventType.startsWith('Payment')) {
      return topics.paymentEvents;
    } else if (eventType.startsWith('Notification')) {
      return topics.notificationEvents;
    }
    
    // Default to order events topic
    return topics.orderEvents;
  }

  private groupEventsByTopic(events: DomainEvent[]): Map<string, DomainEvent[]> {
    const grouped = new Map<string, DomainEvent[]>();
    
    for (const event of events) {
      const topic = this.getTopicForEvent(event.eventType);
      if (!grouped.has(topic)) {
        grouped.set(topic, []);
      }
      grouped.get(topic).push(event);
    }
    
    return grouped;
  }

  // Create domain event helper
  createDomainEvent(
    aggregateId: string,
    eventType: string,
    eventData: any,
    version: number = 1,
    correlationId?: string,
    causationId?: string,
  ): DomainEvent {
    return {
      aggregateId,
      eventType,
      eventData,
      version,
      timestamp: new Date(),
      correlationId,
      causationId,
    };
  }
}