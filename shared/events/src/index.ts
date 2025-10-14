// Export all types
export * from './types';

// Export Kafka utilities
export { KafkaEventPublisher } from './kafka/publisher';
export { KafkaEventConsumer } from './kafka/consumer';
export type { KafkaPublisherConfig } from './kafka/publisher';
export type { KafkaConsumerConfig } from './kafka/consumer';

// Export utility functions
export {
  createLogger,
  logger,
  LogLevel,
  createChildLogger,
  logPerformance,
  createPerformanceTimer,
  safeStringify,
} from './utils/logger';

export {
  initializeTracing,
  createTracer,
  getTracer,
  createSpan,
  extractSpanContext,
  injectSpanContext,
  extractSpanContextFromTextMap,
  injectSpanContextIntoTextMap,
  traced,
  wrapWithTracing,
  createChildSpan,
  finishSpan,
  closeTracer,
  ActiveSpanManager,
} from './utils/tracing';

// Export event factory functions
import { v4 as uuidv4 } from 'uuid';
import {
  BaseEvent,
  EventMetadata,
  UserEvent,
  UserEventType,
  UserEventData,
  OrderEvent,
  OrderEventType,
  OrderEventData,
  ProductEvent,
  ProductEventType,
  ProductEventData,
  PaymentEvent,
  PaymentEventType,
  PaymentEventData,
  NotificationEvent,
  NotificationEventType,
  NotificationEventData,
  AnalyticsEvent,
  AnalyticsEventType,
  AnalyticsEventData,
} from './types';

// Event factory functions for creating events with proper structure
export function createEventMetadata(
  source: string,
  version: string = '1.0.0',
  traceId?: string,
  spanId?: string
): EventMetadata {
  return {
    source,
    version,
    traceId: traceId || uuidv4(),
    spanId: spanId || uuidv4(),
  };
}

export function createBaseEvent(
  aggregateId: string,
  aggregateVersion: number,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): Omit<BaseEvent, 'eventId' | 'timestamp'> {
  return {
    aggregateId,
    aggregateVersion,
    metadata,
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
  };
}

export function createUserEvent(
  eventType: UserEventType,
  aggregateId: string,
  aggregateVersion: number,
  data: UserEventData,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): UserEvent {
  return {
    eventId: uuidv4(),
    eventType,
    aggregateId,
    aggregateVersion,
    timestamp: Date.now(),
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
    metadata,
    data,
  };
}

export function createOrderEvent(
  eventType: OrderEventType,
  aggregateId: string,
  aggregateVersion: number,
  data: OrderEventData,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): OrderEvent {
  return {
    eventId: uuidv4(),
    eventType,
    aggregateId,
    aggregateVersion,
    timestamp: Date.now(),
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
    metadata,
    data,
  };
}

export function createProductEvent(
  eventType: ProductEventType,
  aggregateId: string,
  aggregateVersion: number,
  data: ProductEventData,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): ProductEvent {
  return {
    eventId: uuidv4(),
    eventType,
    aggregateId,
    aggregateVersion,
    timestamp: Date.now(),
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
    metadata,
    data,
  };
}

export function createPaymentEvent(
  eventType: PaymentEventType,
  aggregateId: string,
  aggregateVersion: number,
  data: PaymentEventData,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): PaymentEvent {
  return {
    eventId: uuidv4(),
    eventType,
    aggregateId,
    aggregateVersion,
    timestamp: Date.now(),
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
    metadata,
    data,
  };
}

export function createNotificationEvent(
  eventType: NotificationEventType,
  aggregateId: string,
  aggregateVersion: number,
  data: NotificationEventData,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): NotificationEvent {
  return {
    eventId: uuidv4(),
    eventType,
    aggregateId,
    aggregateVersion,
    timestamp: Date.now(),
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
    metadata,
    data,
  };
}

export function createAnalyticsEvent(
  eventType: AnalyticsEventType,
  aggregateId: string,
  aggregateVersion: number,
  data: AnalyticsEventData,
  metadata: EventMetadata,
  correlationId?: string,
  causationId?: string
): AnalyticsEvent {
  return {
    eventId: uuidv4(),
    eventType,
    aggregateId,
    aggregateVersion,
    timestamp: Date.now(),
    correlationId: correlationId || uuidv4(),
    causationId: causationId || uuidv4(),
    metadata,
    data,
  };
}

// Utility function to validate events
export function validateEvent(event: any): boolean {
  if (!event || typeof event !== 'object') {
    return false;
  }

  const requiredFields = [
    'eventId',
    'eventType',
    'aggregateId',
    'aggregateVersion',
    'timestamp',
    'metadata',
    'data',
  ];

  for (const field of requiredFields) {
    if (!(field in event)) {
      return false;
    }
  }

  // Validate metadata structure
  if (!event.metadata || typeof event.metadata !== 'object') {
    return false;
  }

  const requiredMetadataFields = ['source', 'version'];
  for (const field of requiredMetadataFields) {
    if (!(field in event.metadata)) {
      return false;
    }
  }

  return true;
}

// Utility function to extract correlation ID from event
export function getCorrelationId(event: BaseEvent): string {
  return event.correlationId || event.eventId;
}

// Utility function to create causation chain
export function createCausationChain(parentEvent: BaseEvent, _childEventId: string): {
  correlationId: string;
  causationId: string;
} {
  return {
    correlationId: getCorrelationId(parentEvent),
    causationId: parentEvent.eventId,
  };
}

// Constants for topic names
export const TOPICS = {
  USER_EVENTS: 'user-events',
  ORDER_EVENTS: 'order-events',
  PRODUCT_EVENTS: 'product-events',
  PAYMENT_EVENTS: 'payment-events',
  NOTIFICATION_EVENTS: 'notification-events',
  ANALYTICS_EVENTS: 'analytics-events',
} as const;

// Constants for schema names
export const SCHEMAS = {
  USER_EVENT: 'user-event',
  ORDER_EVENT: 'order-event',
  PRODUCT_EVENT: 'product-event',
  PAYMENT_EVENT: 'payment-event',
  NOTIFICATION_EVENT: 'notification-event',
  ANALYTICS_EVENT: 'analytics-event',
} as const;

// Error classes for event handling
export class EventValidationError extends Error {
  constructor(message: string, public event?: any) {
    super(message);
    this.name = 'EventValidationError';
  }
}

export class EventPublishError extends Error {
  constructor(message: string, public event?: any, public originalError?: Error) {
    super(message);
    this.name = 'EventPublishError';
  }
}

export class EventHandlingError extends Error {
  constructor(message: string, public event?: any, public originalError?: Error) {
    super(message);
    this.name = 'EventHandlingError';
  }
}

export class EventDeserializationError extends Error {
  constructor(message: string, public rawData?: any, public originalError?: Error) {
    super(message);
    this.name = 'EventDeserializationError';
  }
}