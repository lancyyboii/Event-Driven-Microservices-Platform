"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventDeserializationError = exports.EventHandlingError = exports.EventPublishError = exports.EventValidationError = exports.SCHEMAS = exports.TOPICS = exports.ActiveSpanManager = exports.closeTracer = exports.finishSpan = exports.createChildSpan = exports.wrapWithTracing = exports.traced = exports.injectSpanContextIntoTextMap = exports.extractSpanContextFromTextMap = exports.injectSpanContext = exports.extractSpanContext = exports.createSpan = exports.getTracer = exports.createTracer = exports.initializeTracing = exports.safeStringify = exports.createPerformanceTimer = exports.logPerformance = exports.createChildLogger = exports.LogLevel = exports.logger = exports.createLogger = exports.KafkaEventConsumer = exports.KafkaEventPublisher = void 0;
exports.createEventMetadata = createEventMetadata;
exports.createBaseEvent = createBaseEvent;
exports.createUserEvent = createUserEvent;
exports.createOrderEvent = createOrderEvent;
exports.createProductEvent = createProductEvent;
exports.createPaymentEvent = createPaymentEvent;
exports.createNotificationEvent = createNotificationEvent;
exports.createAnalyticsEvent = createAnalyticsEvent;
exports.validateEvent = validateEvent;
exports.getCorrelationId = getCorrelationId;
exports.createCausationChain = createCausationChain;
__exportStar(require("./types"), exports);
var publisher_1 = require("./kafka/publisher");
Object.defineProperty(exports, "KafkaEventPublisher", { enumerable: true, get: function () { return publisher_1.KafkaEventPublisher; } });
var consumer_1 = require("./kafka/consumer");
Object.defineProperty(exports, "KafkaEventConsumer", { enumerable: true, get: function () { return consumer_1.KafkaEventConsumer; } });
var logger_1 = require("./utils/logger");
Object.defineProperty(exports, "createLogger", { enumerable: true, get: function () { return logger_1.createLogger; } });
Object.defineProperty(exports, "logger", { enumerable: true, get: function () { return logger_1.logger; } });
Object.defineProperty(exports, "LogLevel", { enumerable: true, get: function () { return logger_1.LogLevel; } });
Object.defineProperty(exports, "createChildLogger", { enumerable: true, get: function () { return logger_1.createChildLogger; } });
Object.defineProperty(exports, "logPerformance", { enumerable: true, get: function () { return logger_1.logPerformance; } });
Object.defineProperty(exports, "createPerformanceTimer", { enumerable: true, get: function () { return logger_1.createPerformanceTimer; } });
Object.defineProperty(exports, "safeStringify", { enumerable: true, get: function () { return logger_1.safeStringify; } });
var tracing_1 = require("./utils/tracing");
Object.defineProperty(exports, "initializeTracing", { enumerable: true, get: function () { return tracing_1.initializeTracing; } });
Object.defineProperty(exports, "createTracer", { enumerable: true, get: function () { return tracing_1.createTracer; } });
Object.defineProperty(exports, "getTracer", { enumerable: true, get: function () { return tracing_1.getTracer; } });
Object.defineProperty(exports, "createSpan", { enumerable: true, get: function () { return tracing_1.createSpan; } });
Object.defineProperty(exports, "extractSpanContext", { enumerable: true, get: function () { return tracing_1.extractSpanContext; } });
Object.defineProperty(exports, "injectSpanContext", { enumerable: true, get: function () { return tracing_1.injectSpanContext; } });
Object.defineProperty(exports, "extractSpanContextFromTextMap", { enumerable: true, get: function () { return tracing_1.extractSpanContextFromTextMap; } });
Object.defineProperty(exports, "injectSpanContextIntoTextMap", { enumerable: true, get: function () { return tracing_1.injectSpanContextIntoTextMap; } });
Object.defineProperty(exports, "traced", { enumerable: true, get: function () { return tracing_1.traced; } });
Object.defineProperty(exports, "wrapWithTracing", { enumerable: true, get: function () { return tracing_1.wrapWithTracing; } });
Object.defineProperty(exports, "createChildSpan", { enumerable: true, get: function () { return tracing_1.createChildSpan; } });
Object.defineProperty(exports, "finishSpan", { enumerable: true, get: function () { return tracing_1.finishSpan; } });
Object.defineProperty(exports, "closeTracer", { enumerable: true, get: function () { return tracing_1.closeTracer; } });
Object.defineProperty(exports, "ActiveSpanManager", { enumerable: true, get: function () { return tracing_1.ActiveSpanManager; } });
const uuid_1 = require("uuid");
function createEventMetadata(source, version = '1.0.0', traceId, spanId) {
    return {
        source,
        version,
        traceId: traceId || (0, uuid_1.v4)(),
        spanId: spanId || (0, uuid_1.v4)(),
    };
}
function createBaseEvent(aggregateId, aggregateVersion, metadata, correlationId, causationId) {
    return {
        aggregateId,
        aggregateVersion,
        metadata,
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
    };
}
function createUserEvent(eventType, aggregateId, aggregateVersion, data, metadata, correlationId, causationId) {
    return {
        eventId: (0, uuid_1.v4)(),
        eventType,
        aggregateId,
        aggregateVersion,
        timestamp: Date.now(),
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
        metadata,
        data,
    };
}
function createOrderEvent(eventType, aggregateId, aggregateVersion, data, metadata, correlationId, causationId) {
    return {
        eventId: (0, uuid_1.v4)(),
        eventType,
        aggregateId,
        aggregateVersion,
        timestamp: Date.now(),
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
        metadata,
        data,
    };
}
function createProductEvent(eventType, aggregateId, aggregateVersion, data, metadata, correlationId, causationId) {
    return {
        eventId: (0, uuid_1.v4)(),
        eventType,
        aggregateId,
        aggregateVersion,
        timestamp: Date.now(),
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
        metadata,
        data,
    };
}
function createPaymentEvent(eventType, aggregateId, aggregateVersion, data, metadata, correlationId, causationId) {
    return {
        eventId: (0, uuid_1.v4)(),
        eventType,
        aggregateId,
        aggregateVersion,
        timestamp: Date.now(),
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
        metadata,
        data,
    };
}
function createNotificationEvent(eventType, aggregateId, aggregateVersion, data, metadata, correlationId, causationId) {
    return {
        eventId: (0, uuid_1.v4)(),
        eventType,
        aggregateId,
        aggregateVersion,
        timestamp: Date.now(),
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
        metadata,
        data,
    };
}
function createAnalyticsEvent(eventType, aggregateId, aggregateVersion, data, metadata, correlationId, causationId) {
    return {
        eventId: (0, uuid_1.v4)(),
        eventType,
        aggregateId,
        aggregateVersion,
        timestamp: Date.now(),
        correlationId: correlationId || (0, uuid_1.v4)(),
        causationId: causationId || (0, uuid_1.v4)(),
        metadata,
        data,
    };
}
function validateEvent(event) {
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
function getCorrelationId(event) {
    return event.correlationId || event.eventId;
}
function createCausationChain(parentEvent, _childEventId) {
    return {
        correlationId: getCorrelationId(parentEvent),
        causationId: parentEvent.eventId,
    };
}
exports.TOPICS = {
    USER_EVENTS: 'user-events',
    ORDER_EVENTS: 'order-events',
    PRODUCT_EVENTS: 'product-events',
    PAYMENT_EVENTS: 'payment-events',
    NOTIFICATION_EVENTS: 'notification-events',
    ANALYTICS_EVENTS: 'analytics-events',
};
exports.SCHEMAS = {
    USER_EVENT: 'user-event',
    ORDER_EVENT: 'order-event',
    PRODUCT_EVENT: 'product-event',
    PAYMENT_EVENT: 'payment-event',
    NOTIFICATION_EVENT: 'notification-event',
    ANALYTICS_EVENT: 'analytics-event',
};
class EventValidationError extends Error {
    constructor(message, event) {
        super(message);
        this.event = event;
        this.name = 'EventValidationError';
    }
}
exports.EventValidationError = EventValidationError;
class EventPublishError extends Error {
    constructor(message, event, originalError) {
        super(message);
        this.event = event;
        this.originalError = originalError;
        this.name = 'EventPublishError';
    }
}
exports.EventPublishError = EventPublishError;
class EventHandlingError extends Error {
    constructor(message, event, originalError) {
        super(message);
        this.event = event;
        this.originalError = originalError;
        this.name = 'EventHandlingError';
    }
}
exports.EventHandlingError = EventHandlingError;
class EventDeserializationError extends Error {
    constructor(message, rawData, originalError) {
        super(message);
        this.rawData = rawData;
        this.originalError = originalError;
        this.name = 'EventDeserializationError';
    }
}
exports.EventDeserializationError = EventDeserializationError;
//# sourceMappingURL=index.js.map