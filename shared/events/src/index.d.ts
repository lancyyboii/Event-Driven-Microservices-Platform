export * from './types';
export { KafkaEventPublisher } from './kafka/publisher';
export { KafkaEventConsumer } from './kafka/consumer';
export type { KafkaPublisherConfig } from './kafka/publisher';
export type { KafkaConsumerConfig } from './kafka/consumer';
export { createLogger, logger, LogLevel, createChildLogger, logPerformance, createPerformanceTimer, safeStringify, } from './utils/logger';
export { initializeTracing, createTracer, getTracer, createSpan, extractSpanContext, injectSpanContext, extractSpanContextFromTextMap, injectSpanContextIntoTextMap, traced, wrapWithTracing, createChildSpan, finishSpan, closeTracer, ActiveSpanManager, } from './utils/tracing';
import { BaseEvent, EventMetadata, UserEvent, UserEventType, UserEventData, OrderEvent, OrderEventType, OrderEventData, ProductEvent, ProductEventType, ProductEventData, PaymentEvent, PaymentEventType, PaymentEventData, NotificationEvent, NotificationEventType, NotificationEventData, AnalyticsEvent, AnalyticsEventType, AnalyticsEventData } from './types';
export declare function createEventMetadata(source: string, version?: string, traceId?: string, spanId?: string): EventMetadata;
export declare function createBaseEvent(aggregateId: string, aggregateVersion: number, metadata: EventMetadata, correlationId?: string, causationId?: string): Omit<BaseEvent, 'eventId' | 'timestamp'>;
export declare function createUserEvent(eventType: UserEventType, aggregateId: string, aggregateVersion: number, data: UserEventData, metadata: EventMetadata, correlationId?: string, causationId?: string): UserEvent;
export declare function createOrderEvent(eventType: OrderEventType, aggregateId: string, aggregateVersion: number, data: OrderEventData, metadata: EventMetadata, correlationId?: string, causationId?: string): OrderEvent;
export declare function createProductEvent(eventType: ProductEventType, aggregateId: string, aggregateVersion: number, data: ProductEventData, metadata: EventMetadata, correlationId?: string, causationId?: string): ProductEvent;
export declare function createPaymentEvent(eventType: PaymentEventType, aggregateId: string, aggregateVersion: number, data: PaymentEventData, metadata: EventMetadata, correlationId?: string, causationId?: string): PaymentEvent;
export declare function createNotificationEvent(eventType: NotificationEventType, aggregateId: string, aggregateVersion: number, data: NotificationEventData, metadata: EventMetadata, correlationId?: string, causationId?: string): NotificationEvent;
export declare function createAnalyticsEvent(eventType: AnalyticsEventType, aggregateId: string, aggregateVersion: number, data: AnalyticsEventData, metadata: EventMetadata, correlationId?: string, causationId?: string): AnalyticsEvent;
export declare function validateEvent(event: any): boolean;
export declare function getCorrelationId(event: BaseEvent): string;
export declare function createCausationChain(parentEvent: BaseEvent, _childEventId: string): {
    correlationId: string;
    causationId: string;
};
export declare const TOPICS: {
    readonly USER_EVENTS: "user-events";
    readonly ORDER_EVENTS: "order-events";
    readonly PRODUCT_EVENTS: "product-events";
    readonly PAYMENT_EVENTS: "payment-events";
    readonly NOTIFICATION_EVENTS: "notification-events";
    readonly ANALYTICS_EVENTS: "analytics-events";
};
export declare const SCHEMAS: {
    readonly USER_EVENT: "user-event";
    readonly ORDER_EVENT: "order-event";
    readonly PRODUCT_EVENT: "product-event";
    readonly PAYMENT_EVENT: "payment-event";
    readonly NOTIFICATION_EVENT: "notification-event";
    readonly ANALYTICS_EVENT: "analytics-event";
};
export declare class EventValidationError extends Error {
    event?: any | undefined;
    constructor(message: string, event?: any | undefined);
}
export declare class EventPublishError extends Error {
    event?: any | undefined;
    originalError?: Error | undefined;
    constructor(message: string, event?: any | undefined, originalError?: Error | undefined);
}
export declare class EventHandlingError extends Error {
    event?: any | undefined;
    originalError?: Error | undefined;
    constructor(message: string, event?: any | undefined, originalError?: Error | undefined);
}
export declare class EventDeserializationError extends Error {
    rawData?: any | undefined;
    originalError?: Error | undefined;
    constructor(message: string, rawData?: any | undefined, originalError?: Error | undefined);
}
//# sourceMappingURL=index.d.ts.map