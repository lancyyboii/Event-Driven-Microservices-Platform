import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { OrderEvent } from '../entities/order-event.entity';

@Injectable()
export class OrderEventRepository {
  constructor(
    @InjectRepository(OrderEvent)
    private orderEventRepository: Repository<OrderEvent>,
  ) {}

  async create(eventData: Partial<OrderEvent>): Promise<OrderEvent> {
    const event = this.orderEventRepository.create(eventData);
    return this.orderEventRepository.save(event);
  }

  async createMany(eventsData: Partial<OrderEvent>[]): Promise<OrderEvent[]> {
    const events = this.orderEventRepository.create(eventsData);
    return this.orderEventRepository.save(events);
  }

  async findById(id: string): Promise<OrderEvent | null> {
    return this.orderEventRepository.findOne({
      where: { id },
    });
  }

  async findByAggregateId(aggregateId: string): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: { aggregateId },
      order: { version: 'ASC' },
    });
  }

  async findByAggregateIdFromVersion(
    aggregateId: string,
    fromVersion: number,
  ): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: {
        aggregateId,
        version: MoreThan(fromVersion),
      },
      order: { version: 'ASC' },
    });
  }

  async findByEventType(eventType: string): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: { eventType },
      order: { createdAt: 'DESC' },
    });
  }

  async findByEventTypes(eventTypes: string[]): Promise<OrderEvent[]> {
    return this.orderEventRepository
      .createQueryBuilder('event')
      .where('event.eventType IN (:...eventTypes)', { eventTypes })
      .orderBy('event.createdAt', 'DESC')
      .getMany();
  }

  async findByCorrelationId(correlationId: string): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: { correlationId },
      order: { createdAt: 'ASC' },
    });
  }

  async findByCausationId(causationId: string): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: { causationId },
      order: { createdAt: 'ASC' },
    });
  }

  async findByUserId(userId: string): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async getLatestVersion(aggregateId: string): Promise<number> {
    const result = await this.orderEventRepository
      .createQueryBuilder('event')
      .select('MAX(event.version)', 'maxVersion')
      .where('event.aggregateId = :aggregateId', { aggregateId })
      .getRawOne();

    return parseInt(result?.maxVersion) || 0;
  }

  async findLatestEvent(aggregateId: string): Promise<OrderEvent | null> {
    return this.orderEventRepository.findOne({
      where: { aggregateId },
      order: { version: 'DESC' },
    });
  }

  async findEventsByDateRange(startDate: Date, endDate: Date): Promise<OrderEvent[]> {
    return this.orderEventRepository
      .createQueryBuilder('event')
      .where('event.createdAt >= :startDate', { startDate })
      .andWhere('event.createdAt <= :endDate', { endDate })
      .orderBy('event.createdAt', 'ASC')
      .getMany();
  }

  async findEventsAfterTimestamp(timestamp: Date): Promise<OrderEvent[]> {
    return this.orderEventRepository.find({
      where: {
        createdAt: MoreThan(timestamp),
      },
      order: { createdAt: 'ASC' },
    });
  }

  async getEventStatistics(): Promise<{
    totalEvents: number;
    eventTypeBreakdown: Record<string, number>;
    eventsToday: number;
    eventsThisWeek: number;
    eventsThisMonth: number;
  }> {
    const totalEvents = await this.orderEventRepository.count();

    // Get event type breakdown
    const eventTypeResult = await this.orderEventRepository
      .createQueryBuilder('event')
      .select('event.eventType', 'eventType')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.eventType')
      .getRawMany();

    const eventTypeBreakdown = eventTypeResult.reduce((acc, row) => {
      acc[row.eventType] = parseInt(row.count);
      return acc;
    }, {} as Record<string, number>);

    // Get events for different time periods
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thisWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const eventsToday = await this.orderEventRepository.count({
      where: {
        createdAt: MoreThan(today),
      },
    });

    const eventsThisWeek = await this.orderEventRepository.count({
      where: {
        createdAt: MoreThan(thisWeek),
      },
    });

    const eventsThisMonth = await this.orderEventRepository.count({
      where: {
        createdAt: MoreThan(thisMonth),
      },
    });

    return {
      totalEvents,
      eventTypeBreakdown,
      eventsToday,
      eventsThisWeek,
      eventsThisMonth,
    };
  }

  async findEventsByAggregateIds(aggregateIds: string[]): Promise<OrderEvent[]> {
    return this.orderEventRepository
      .createQueryBuilder('event')
      .where('event.aggregateId IN (:...aggregateIds)', { aggregateIds })
      .orderBy('event.aggregateId', 'ASC')
      .addOrderBy('event.version', 'ASC')
      .getMany();
  }

  async deleteEventsByAggregateId(aggregateId: string): Promise<boolean> {
    const result = await this.orderEventRepository.delete({ aggregateId });
    return result.affected > 0;
  }

  async exists(aggregateId: string, version: number): Promise<boolean> {
    const count = await this.orderEventRepository.count({
      where: { aggregateId, version },
    });
    return count > 0;
  }

  async count(aggregateId?: string): Promise<number> {
    const where = aggregateId ? { aggregateId } : {};
    return this.orderEventRepository.count({ where });
  }

  async findDuplicateEvents(): Promise<OrderEvent[]> {
    const result = await this.orderEventRepository
      .createQueryBuilder('event')
      .select('event.aggregateId', 'aggregateId')
      .addSelect('event.version', 'version')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.aggregateId')
      .addGroupBy('event.version')
      .having('COUNT(*) > 1')
      .getRawMany();

    if (result.length === 0) {
      return [];
    }

    const duplicateConditions = result.map(row => ({
      aggregateId: row.aggregateId,
      version: row.version,
    }));

    return this.orderEventRepository
      .createQueryBuilder('event')
      .where(duplicateConditions.map((_, index) => 
        `(event.aggregateId = :aggregateId${index} AND event.version = :version${index})`
      ).join(' OR '))
      .setParameters(
        duplicateConditions.reduce((params, condition, index) => {
          params[`aggregateId${index}`] = condition.aggregateId;
          params[`version${index}`] = condition.version;
          return params;
        }, {} as Record<string, any>)
      )
      .orderBy('event.aggregateId', 'ASC')
      .addOrderBy('event.version', 'ASC')
      .addOrderBy('event.createdAt', 'ASC')
      .getMany();
  }

  async getEventStream(
    aggregateId?: string,
    fromVersion?: number,
    limit?: number,
  ): Promise<OrderEvent[]> {
    const queryBuilder = this.orderEventRepository
      .createQueryBuilder('event')
      .orderBy('event.createdAt', 'ASC');

    if (aggregateId) {
      queryBuilder.where('event.aggregateId = :aggregateId', { aggregateId });
    }

    if (fromVersion !== undefined) {
      queryBuilder.andWhere('event.version > :fromVersion', { fromVersion });
    }

    if (limit) {
      queryBuilder.limit(limit);
    }

    return queryBuilder.getMany();
  }

  async appendEvent(
    aggregateId: string,
    eventType: string,
    eventData: any,
    expectedVersion: number,
    correlationId?: string,
    causationId?: string,
    userId?: string,
    metadata?: any,
  ): Promise<OrderEvent> {
    // Check for concurrency conflicts
    const currentVersion = await this.getLatestVersion(aggregateId);
    
    if (currentVersion !== expectedVersion) {
      throw new Error(
        `Concurrency conflict: Expected version ${expectedVersion}, but current version is ${currentVersion}`
      );
    }

    const event = OrderEvent.create(
      aggregateId,
      eventType,
      eventData,
      expectedVersion + 1,
      correlationId,
      causationId,
      userId,
      metadata,
    );

    return this.create(event);
  }
}