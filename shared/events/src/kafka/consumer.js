"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaEventConsumer = void 0;
const kafkajs_1 = require("kafkajs");
const confluent_schema_registry_1 = require("@kafkajs/confluent-schema-registry");
const logger_1 = require("../utils/logger");
const tracing_1 = require("../utils/tracing");
const logger = (0, logger_1.createLogger)('KafkaEventConsumer');
const tracer = (0, tracing_1.createTracer)('kafka-consumer');
class KafkaEventConsumer {
    constructor(config) {
        this.config = config;
        this.handlers = new Map();
        this.isRunning = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: config.clientId,
            brokers: config.brokers,
        });
        this.consumer = this.kafka.consumer({
            groupId: config.groupId,
            sessionTimeout: config.sessionTimeout || 30000,
            heartbeatInterval: config.heartbeatInterval || 3000,
            maxWaitTimeInMs: config.maxWaitTimeInMs || 5000,
            minBytes: config.minBytes || 1,
            maxBytes: config.maxBytes || 1048576,
            maxBytesPerPartition: config.maxBytesPerPartition || 1048576,
            allowAutoTopicCreation: config.allowAutoTopicCreation || false,
        });
        this.schemaRegistry = new confluent_schema_registry_1.SchemaRegistry({
            host: config.schemaRegistryUrl,
        });
    }
    registerHandler(eventType, handler) {
        if (!this.handlers.has(eventType)) {
            this.handlers.set(eventType, []);
        }
        this.handlers.get(eventType).push(handler);
        logger.info('Event handler registered', {
            eventType,
            handlerCount: this.handlers.get(eventType).length,
        });
    }
    unregisterHandler(eventType, handler) {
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
    async start() {
        if (this.isRunning)
            return;
        const span = tracer.startSpan('kafka-consumer-start');
        try {
            await this.consumer.connect();
            for (const topic of this.config.topics) {
                await this.consumer.subscribe({
                    topic,
                    fromBeginning: this.config.fromBeginning || false,
                });
            }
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
        }
        catch (error) {
            logger.error('Failed to start Kafka consumer', error);
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            throw error;
        }
        finally {
            span.finish();
        }
    }
    async stop() {
        if (!this.isRunning)
            return;
        const span = tracer.startSpan('kafka-consumer-stop');
        try {
            await this.consumer.disconnect();
            this.isRunning = false;
            logger.info('Kafka consumer stopped successfully');
            span.setTag('success', true);
        }
        catch (error) {
            logger.error('Failed to stop Kafka consumer', error);
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            throw error;
        }
        finally {
            span.finish();
        }
    }
    async handleMessage(payload) {
        const { topic, partition, message } = payload;
        const span = tracer.startSpan('kafka-handle-message');
        span.setTag('topic', topic);
        span.setTag('partition', partition);
        span.setTag('offset', message.offset);
        try {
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
            const event = await this.deserializeEvent(message.value, eventType, headers);
            const handlers = this.handlers.get(eventType) || [];
            if (handlers.length === 0) {
                logger.debug('No handlers registered for event type', {
                    eventType,
                    topic,
                    eventId: event.eventId,
                });
                return;
            }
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
                }
                catch (error) {
                    handlerSpan.setTag('error', true);
                    handlerSpan.setTag('error.message', error instanceof Error ? error.message : String(error));
                    logger.error('Event handler failed', {
                        eventType,
                        eventId: event.eventId,
                        handlerName: handler.constructor.name,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    throw error;
                }
                finally {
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
        }
        catch (error) {
            logger.error('Failed to process message', {
                topic,
                partition,
                offset: message.offset,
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
    extractHeaders(headers) {
        const result = {};
        if (headers) {
            for (const [key, value] of Object.entries(headers)) {
                if (Buffer.isBuffer(value)) {
                    result[key] = value.toString('utf8');
                }
                else if (typeof value === 'string') {
                    result[key] = value;
                }
            }
        }
        return result;
    }
    async deserializeEvent(value, eventType, headers) {
        if (!value) {
            throw new Error('Message value is null');
        }
        try {
            const decodedEvent = await this.schemaRegistry.decode(value);
            if (!decodedEvent || typeof decodedEvent !== 'object') {
                throw new Error('Invalid event structure after deserialization');
            }
            return decodedEvent;
        }
        catch (error) {
            logger.error('Failed to deserialize event', {
                eventType,
                eventId: headers.eventId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    async healthCheck() {
        try {
            return this.isRunning;
        }
        catch (error) {
            logger.error('Health check failed', error);
            return false;
        }
    }
    getMetrics() {
        return {
            isRunning: this.isRunning,
            registeredHandlers: Object.fromEntries(Array.from(this.handlers.entries()).map(([eventType, handlers]) => [
                eventType,
                handlers.length,
            ])),
            topics: this.config.topics,
            groupId: this.config.groupId,
        };
    }
}
exports.KafkaEventConsumer = KafkaEventConsumer;
//# sourceMappingURL=consumer.js.map