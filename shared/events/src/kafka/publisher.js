"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaEventPublisher = void 0;
const kafkajs_1 = require("kafkajs");
const confluent_schema_registry_1 = require("@kafkajs/confluent-schema-registry");
const logger_1 = require("../utils/logger");
const tracing_1 = require("../utils/tracing");
const logger = (0, logger_1.createLogger)('KafkaEventPublisher');
const tracer = (0, tracing_1.createTracer)('kafka-publisher');
class KafkaEventPublisher {
    constructor(config) {
        this.isConnected = false;
        this.kafka = new kafkajs_1.Kafka({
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
        this.schemaRegistry = new confluent_schema_registry_1.SchemaRegistry({
            host: config.schemaRegistryUrl,
        });
    }
    async connect() {
        if (this.isConnected)
            return;
        const span = tracer.startSpan('kafka-publisher-connect');
        try {
            await this.producer.connect();
            this.isConnected = true;
            logger.info('Kafka producer connected successfully');
            span.setTag('success', true);
        }
        catch (error) {
            logger.error('Failed to connect Kafka producer', error);
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            throw error;
        }
        finally {
            span.finish();
        }
    }
    async disconnect() {
        if (!this.isConnected)
            return;
        const span = tracer.startSpan('kafka-publisher-disconnect');
        try {
            await this.producer.disconnect();
            this.isConnected = false;
            logger.info('Kafka producer disconnected successfully');
            span.setTag('success', true);
        }
        catch (error) {
            logger.error('Failed to disconnect Kafka producer', error);
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            throw error;
        }
        finally {
            span.finish();
        }
    }
    async publish(event) {
        const spanOptions = {};
        if (event.metadata.spanId) {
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
            const record = {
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
        }
        catch (error) {
            logger.error('Failed to publish event', {
                eventType: event.eventType,
                eventId: event.eventId,
                error: error instanceof Error ? error.message : String(error),
            });
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            throw error;
        }
        finally {
            span.finish();
        }
    }
    async publishBatch(events) {
        const span = tracer.startSpan('kafka-publish-batch');
        span.setTag('batch.size', events.length);
        try {
            if (!this.isConnected) {
                await this.connect();
            }
            const eventsByTopic = new Map();
            for (const event of events) {
                const topic = this.getTopicForEvent(event.eventType);
                if (!eventsByTopic.has(topic)) {
                    eventsByTopic.set(topic, []);
                }
                eventsByTopic.get(topic).push(event);
            }
            const promises = [];
            for (const [topic, topicEvents] of eventsByTopic) {
                const messages = await Promise.all(topicEvents.map(event => this.serializeEvent(event)));
                const record = {
                    topic,
                    messages,
                };
                promises.push(this.producer.send(record).then(() => { }));
            }
            await Promise.all(promises);
            logger.info('Event batch published successfully', {
                batchSize: events.length,
                topics: Array.from(eventsByTopic.keys()),
            });
            span.setTag('success', true);
            span.setTag('topics', Array.from(eventsByTopic.keys()).join(','));
        }
        catch (error) {
            logger.error('Failed to publish event batch', {
                batchSize: events.length,
                error: error instanceof Error ? error.message : String(error),
            });
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            throw error;
        }
        finally {
            span.finish();
        }
    }
    async serializeEvent(event) {
        const schemaName = this.getSchemaNameForEvent(event.eventType);
        try {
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
        }
        catch (error) {
            logger.error('Failed to serialize event', {
                eventType: event.eventType,
                eventId: event.eventId,
                schemaName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    getTopicForEvent(eventType) {
        const topicMap = {
            'USER_CREATED': 'user-events',
            'USER_UPDATED': 'user-events',
            'USER_DELETED': 'user-events',
            'USER_ACTIVATED': 'user-events',
            'USER_DEACTIVATED': 'user-events',
            'USER_LOGIN': 'user-events',
            'USER_LOGOUT': 'user-events',
            'USER_PASSWORD_CHANGED': 'user-events',
            'USER_PROFILE_UPDATED': 'user-events',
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
    getSchemaNameForEvent(eventType) {
        if (eventType.startsWith('USER_'))
            return 'user-event';
        if (eventType.startsWith('ORDER_'))
            return 'order-event';
        if (eventType.startsWith('PRODUCT_') || eventType.startsWith('INVENTORY_'))
            return 'product-event';
        if (eventType.startsWith('PAYMENT_'))
            return 'payment-event';
        throw new Error(`Unknown event type: ${eventType}`);
    }
}
exports.KafkaEventPublisher = KafkaEventPublisher;
//# sourceMappingURL=publisher.js.map