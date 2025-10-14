import { ConsumerConfig } from 'kafkajs';
import { EventHandler } from '../types';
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
export declare class KafkaEventConsumer {
    private config;
    private kafka;
    private consumer;
    private schemaRegistry;
    private handlers;
    private isRunning;
    constructor(config: KafkaConsumerConfig);
    registerHandler(eventType: string, handler: EventHandler): void;
    unregisterHandler(eventType: string, handler: EventHandler): void;
    start(): Promise<void>;
    stop(): Promise<void>;
    private handleMessage;
    private extractHeaders;
    private deserializeEvent;
    healthCheck(): Promise<boolean>;
    getMetrics(): Record<string, any>;
}
//# sourceMappingURL=consumer.d.ts.map