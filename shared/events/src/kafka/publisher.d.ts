import { DomainEvent, EventPublisher } from '../types';
export interface KafkaPublisherConfig {
    brokers: string[];
    clientId: string;
    schemaRegistryUrl: string;
    retries?: number;
    retryDelayMs?: number;
    batchSize?: number;
}
export declare class KafkaEventPublisher implements EventPublisher {
    private kafka;
    private producer;
    private schemaRegistry;
    private isConnected;
    constructor(config: KafkaPublisherConfig);
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    publish(event: DomainEvent): Promise<void>;
    publishBatch(events: DomainEvent[]): Promise<void>;
    private serializeEvent;
    private getTopicForEvent;
    private getSchemaNameForEvent;
}
//# sourceMappingURL=publisher.d.ts.map