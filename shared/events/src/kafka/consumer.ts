import { Kafka, Consumer, EachMessagePayload, ConsumerConfig } from 'kafkajs';
import { SchemaRegistry } from '@kafkajs/confluent-schema-registry';
import { DomainEvent, EventHandler } from '../types';
import { createLogger } from '../utils/logger';
import { createTracer } from '../utils/tracing';

const logger = createLogger('KafkaEventConsumer');
const tracer = createTracer('kafka-consumer');

export interface KafkaConsumerConfig extends ConsumerConfig {
  brokers: string[];
  clientId: string;
  schemaRegistryUrl: string;
  topics: string[];
  fromBeginning?: boolean;
  autoCommit?: boolean;
  autoCommitInterval?: number;
  sessionTimeout?: number;
  heartbeatInterval?: number;
  maxWaitTimeInMs?: number;
  minBytes?: number;
  maxBytes?: number;
  maxBytesPerPartition?: number;
  allowAutoTopicCreation?: boolean;
}

export class KafkaEventConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private schemaRegistry: SchemaRegistry;
  private handlers = new Map<string, EventHandler[]>();
  private isRunning = false;

  constructor(private config: KafkaConsumerConfig) {
    this.kafka = new Kafka({
      clientId: config.clientId,
      brokers: config.brokers,
    });

    this.consumer = this.kafka.consumer({
      groupId: config.groupId,
      sessionTimeout: config.sessionTimeout || 30000,
      heartbeatInterval: config.heartbeatInterval || 3000,
      maxWaitTimeInMs: config.maxWaitTimeInMs || 5000,
      minBytes: config.minBytes || 1,
      maxBytes: config.maxBytes || 1048576, // 1MB
      maxBytesPerPartition: config.maxBytesPerPartition || 1048576, // 1MB
      allowAutoTopicCreation: config.allowAutoTopicCreation || false,
    });

    this.schemaRegistry = new SchemaRegistry({
      host: config.schemaRegistryUrl,
    });
  }

  registerHandler(eventType: string, handler: EventHandler): void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, []);
    }
    this.handlers.get(eventType)!.push(handler);
    
    logger.info('Event handler registered', {
      eventType,
      handlerCount: this.handlers.get(eventType)!.length,
    });
  }

  unregisterHandler(eventType: string, handler: EventHandler): void {
    const handlers = this.handlers.get(eventType);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
        if (handlers.length === 0) {
          this.handlers.delete(eventType);
        }
        
        logger.info('Event handler unregistered', {
          eventType,
          handlerCount: handlers.length,
        });
      }
    }
  }

  async start(): Promise<void> {
    if (this.isRunning) return;

    const span = tracer.startSpan('kafka-consumer-start');
    
    try {
      await this.consumer.connect();
      
      // Subscribe to topics
      for (const topic of this.config.topics) {
        await this.consumer.subscribe({
          topic,
          fromBeginning: this.config.fromBeginning || false,
        });
      }

      // Start consuming messages
      await this.consumer.run({
        autoCommit: this.config.autoCommit !== false,
        autoCommitInterval: this.config.autoCommitInterval || 5000,
        eachMessage: this.handleMessage.bind(this),
      });

      this.isRunning = true;
      
      logger.info('Kafka consumer started successfully', {
        topics: this.config.topics,
        groupId: this.config.groupId,
      });

      span.setTag('success', true);
      span.setTag('topics', this.config.topics.join(','));
    } catch (error) {
      logger.error('Failed to start Kafka consumer', error);
      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      span.finish();
    }
  }

  async stop(): Promise<void> {
    if (!this.isRunning) return;

    const span = tracer.startSpan('kafka-consumer-stop');
    
    try {
      await this.consumer.disconnect();
      this.isRunning = false;
      
      logger.info('Kafka consumer stopped successfully');
      span.setTag('success', true);
    } catch (error) {
      logger.error('Failed to stop Kafka consumer', error);
      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      span.finish();
    }
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;
    
    const span = tracer.startSpan('kafka-handle-message');
    span.setTag('topic', topic);
    span.setTag('partition', partition);
    span.setTag('offset', message.offset);

    try {
      // Extract headers
      const headers = this.extractHeaders(message.headers);
      const eventType = headers.eventType;

      if (!eventType) {
        logger.warn('Message missing eventType header', {
          topic,
          partition,
          offset: message.offset,
        });
        return;
      }

      span.setTag('event.type', eventType);
      span.setTag('event.id', headers.eventId);
      span.setTag('correlation.id', headers.correlationId);

      // Deserialize the event
      const event = await this.deserializeEvent(message.value, eventType, headers);
      
      // Find handlers for this event type
      const handlers = this.handlers.get(eventType) || [];
      
      if (handlers.length === 0) {
        logger.debug('No handlers registered for event type', {
          eventType,
          topic,
          eventId: event.eventId,
        });
        return;
      }

      // Execute all handlers in parallel
      const handlerPromises = handlers.map(async (handler) => {
        const handlerSpan = tracer.startSpan('event-handler-execute', {
          childOf: span,
        });
        
        try {
          await handler.handle(event);
          handlerSpan.setTag('success', true);
          
          logger.debug('Event handler executed successfully', {
            eventType,
            eventId: event.eventId,
            handlerName: handler.constructor.name,
          });
        } catch (error) {
          handlerSpan.setTag('error', true);
          handlerSpan.setTag('error.message', error instanceof Error ? error.message : String(error));
          
          logger.error('Event handler failed', {
            eventType,
            eventId: event.eventId,
            handlerName: handler.constructor.name,
            error: error instanceof Error ? error.message : String(error),
          });
          
          // Re-throw to trigger retry mechanism
          throw error;
        } finally {
          handlerSpan.finish();
        }
      });

      await Promise.all(handlerPromises);

      logger.info('Message processed successfully', {
        topic,
        partition,
        offset: message.offset,
        eventType,
        eventId: event.eventId,
        handlerCount: handlers.length,
      });

      span.setTag('success', true);
      span.setTag('handler.count', handlers.length);
    } catch (error) {
      logger.error('Failed to process message', {
        topic,
        partition,
        offset: message.offset,
        error: error instanceof Error ? error.message : String(error),
      });

      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      
      // Let Kafka handle retries based on consumer configuration
      throw error;
    } finally {
      span.finish();
    }
  }

  private extractHeaders(headers: any): Record<string, string> {
    const result: Record<string, string> = {};
    
    if (headers) {
      for (const [key, value] of Object.entries(headers)) {
        if (Buffer.isBuffer(value)) {
          result[key] = value.toString('utf8');
        } else if (typeof value === 'string') {
          result[key] = value;
        }
      }
    }
    
    return result;
  }

  private async deserializeEvent(
    value: Buffer | null,
    eventType: string,
    headers: Record<string, string>
  ): Promise<DomainEvent> {
    if (!value) {
      throw new Error('Message value is null');
    }

    try {
      // Note: In a real implementation, you might want to use schema validation
      // For now, we'll use the generic decode method
      const decodedEvent = await this.schemaRegistry.decode(value);
      
      // Validate that the decoded event matches our expected structure
      if (!decodedEvent || typeof decodedEvent !== 'object') {
        throw new Error('Invalid event structure after deserialization');
      }

      return decodedEvent as DomainEvent;
    } catch (error) {
      logger.error('Failed to deserialize event', {
        eventType,
        eventId: headers.eventId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }



  // Health check method
  async healthCheck(): Promise<boolean> {
    try {
      // Simple check to see if consumer is connected
      return this.isRunning;
    } catch (error) {
      logger.error('Health check failed', error);
      return false;
    }
  }

  // Get consumer metrics
  getMetrics(): Record<string, any> {
    return {
      isRunning: this.isRunning,
      registeredHandlers: Object.fromEntries(
        Array.from(this.handlers.entries()).map(([eventType, handlers]) => [
          eventType,
          handlers.length,
        ])
      ),
      topics: this.config.topics,
      groupId: this.config.groupId,
    };
  }
}