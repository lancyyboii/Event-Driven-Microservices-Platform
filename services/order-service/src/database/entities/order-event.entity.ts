import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { ObjectType, Field, ID, Int } from '@nestjs/graphql';

@ObjectType()
@Entity('order_events')
@Index(['aggregateId'])
@Index(['eventType'])
@Index(['createdAt'])
@Index(['aggregateId', 'version'], { unique: true })
export class OrderEvent {
  @Field(() => ID)
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Field()
  @Column('uuid')
  @Index()
  aggregateId: string;

  @Field()
  @Column()
  @Index()
  eventType: string;

  @Field(() => Int)
  @Column('int')
  version: number;

  @Field()
  @Column('jsonb')
  eventData: any;

  @Field({ nullable: true })
  @Column({ nullable: true })
  correlationId?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  causationId?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  userId?: string;

  @Field({ nullable: true })
  @Column('jsonb', { nullable: true })
  metadata?: {
    userAgent?: string;
    ipAddress?: string;
    source?: string;
    traceId?: string;
    spanId?: string;
  };

  @Field()
  @CreateDateColumn()
  createdAt: Date;

  // Helper methods for event sourcing
  static create(
    aggregateId: string,
    eventType: string,
    eventData: any,
    version: number,
    correlationId?: string,
    causationId?: string,
    userId?: string,
    metadata?: any,
  ): OrderEvent {
    const event = new OrderEvent();
    event.aggregateId = aggregateId;
    event.eventType = eventType;
    event.eventData = eventData;
    event.version = version;
    event.correlationId = correlationId;
    event.causationId = causationId;
    event.userId = userId;
    event.metadata = metadata;
    return event;
  }
}