import { PrismaClient, UserEvent } from '@prisma/client';
import { DomainEvent, createLogger, traced } from '@shared/events';

const logger = createLogger('EventStoreService');

export interface EventFilter {
  aggregateId?: string;
  eventType?: string;
  fromVersion?: number;
  toVersion?: number;
  fromTimestamp?: Date;
  toTimestamp?: Date;
}

export interface EventProjection {
  aggregateId: string;
  version: number;
  lastEventTimestamp: Date;
  eventCount: number;
}

export class EventStoreService {
  constructor(private prisma: PrismaClient) {}

  @traced('EventStoreService.saveEvent')
  async saveEvent(event: DomainEvent): Promise<void> {
    try {
      await this.prisma.userEvent.create({
        data: {
          id: event.eventId,
          aggregateId: event.aggregateId,
          aggregateVersion: event.aggregateVersion,
          eventType: event.eventType,
          eventData: event.data,
          metadata: event.metadata,
          timestamp: event.timestamp,
          correlationId: event.correlationId,
          causationId: event.causationId,
        },
      });

      logger.debug('Event saved successfully', {
        eventId: event.eventId,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        version: event.aggregateVersion,
      });
    } catch (error) {
      logger.error('Failed to save event', {
        eventId: event.eventId,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.saveEvents')
  async saveEvents(events: DomainEvent[]): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const event of events) {
          await tx.userEvent.create({
            data: {
              id: event.eventId,
              aggregateId: event.aggregateId,
              aggregateVersion: event.aggregateVersion,
              eventType: event.eventType,
              eventData: event.data,
              metadata: event.metadata,
              timestamp: event.timestamp,
              correlationId: event.correlationId,
              causationId: event.causationId,
            },
          });
        }
      });

      logger.debug('Events saved successfully', {
        count: events.length,
        aggregateIds: [...new Set(events.map(e => e.aggregateId))],
      });
    } catch (error) {
      logger.error('Failed to save events', {
        count: events.length,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.getEvents')
  async getEvents(filter: EventFilter = {}): Promise<UserEvent[]> {
    try {
      const where: any = {};

      if (filter.aggregateId) {
        where.aggregateId = filter.aggregateId;
      }

      if (filter.eventType) {
        where.eventType = filter.eventType;
      }

      if (filter.fromVersion !== undefined || filter.toVersion !== undefined) {
        where.aggregateVersion = {};
        if (filter.fromVersion !== undefined) {
          where.aggregateVersion.gte = filter.fromVersion;
        }
        if (filter.toVersion !== undefined) {
          where.aggregateVersion.lte = filter.toVersion;
        }
      }

      if (filter.fromTimestamp || filter.toTimestamp) {
        where.timestamp = {};
        if (filter.fromTimestamp) {
          where.timestamp.gte = filter.fromTimestamp;
        }
        if (filter.toTimestamp) {
          where.timestamp.lte = filter.toTimestamp;
        }
      }

      const events = await this.prisma.userEvent.findMany({
        where,
        orderBy: [
          { aggregateId: 'asc' },
          { aggregateVersion: 'asc' },
        ],
      });

      logger.debug('Events retrieved successfully', {
        count: events.length,
        filter,
      });

      return events;
    } catch (error) {
      logger.error('Failed to get events', { filter, error: error.message });
      throw error;
    }
  }

  @traced('EventStoreService.getEventsByAggregateId')
  async getEventsByAggregateId(aggregateId: string, fromVersion?: number): Promise<UserEvent[]> {
    try {
      const where: any = { aggregateId };

      if (fromVersion !== undefined) {
        where.aggregateVersion = { gte: fromVersion };
      }

      const events = await this.prisma.userEvent.findMany({
        where,
        orderBy: { aggregateVersion: 'asc' },
      });

      logger.debug('Events retrieved by aggregate ID', {
        aggregateId,
        count: events.length,
        fromVersion,
      });

      return events;
    } catch (error) {
      logger.error('Failed to get events by aggregate ID', {
        aggregateId,
        fromVersion,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.getEventsByType')
  async getEventsByType(eventType: string, limit?: number): Promise<UserEvent[]> {
    try {
      const events = await this.prisma.userEvent.findMany({
        where: { eventType },
        orderBy: { timestamp: 'desc' },
        take: limit,
      });

      logger.debug('Events retrieved by type', {
        eventType,
        count: events.length,
        limit,
      });

      return events;
    } catch (error) {
      logger.error('Failed to get events by type', {
        eventType,
        limit,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.getLatestVersion')
  async getLatestVersion(aggregateId: string): Promise<number> {
    try {
      const latestEvent = await this.prisma.userEvent.findFirst({
        where: { aggregateId },
        orderBy: { aggregateVersion: 'desc' },
        select: { aggregateVersion: true },
      });

      const version = latestEvent?.aggregateVersion || 0;

      logger.debug('Latest version retrieved', {
        aggregateId,
        version,
      });

      return version;
    } catch (error) {
      logger.error('Failed to get latest version', {
        aggregateId,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.getEventProjections')
  async getEventProjections(aggregateIds?: string[]): Promise<EventProjection[]> {
    try {
      const where = aggregateIds ? { aggregateId: { in: aggregateIds } } : {};

      const projections = await this.prisma.userEvent.groupBy({
        by: ['aggregateId'],
        where,
        _max: {
          aggregateVersion: true,
          timestamp: true,
        },
        _count: {
          id: true,
        },
      });

      const result: EventProjection[] = projections.map(p => ({
        aggregateId: p.aggregateId,
        version: p._max.aggregateVersion || 0,
        lastEventTimestamp: p._max.timestamp || new Date(),
        eventCount: p._count.id,
      }));

      logger.debug('Event projections retrieved', {
        count: result.length,
        aggregateIds,
      });

      return result;
    } catch (error) {
      logger.error('Failed to get event projections', {
        aggregateIds,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.getEventStream')
  async getEventStream(
    fromTimestamp?: Date,
    limit = 100,
    offset = 0
  ): Promise<UserEvent[]> {
    try {
      const where = fromTimestamp ? { timestamp: { gte: fromTimestamp } } : {};

      const events = await this.prisma.userEvent.findMany({
        where,
        orderBy: { timestamp: 'asc' },
        skip: offset,
        take: limit,
      });

      logger.debug('Event stream retrieved', {
        count: events.length,
        fromTimestamp,
        limit,
        offset,
      });

      return events;
    } catch (error) {
      logger.error('Failed to get event stream', {
        fromTimestamp,
        limit,
        offset,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.getEventCount')
  async getEventCount(filter: EventFilter = {}): Promise<number> {
    try {
      const where: any = {};

      if (filter.aggregateId) {
        where.aggregateId = filter.aggregateId;
      }

      if (filter.eventType) {
        where.eventType = filter.eventType;
      }

      if (filter.fromTimestamp || filter.toTimestamp) {
        where.timestamp = {};
        if (filter.fromTimestamp) {
          where.timestamp.gte = filter.fromTimestamp;
        }
        if (filter.toTimestamp) {
          where.timestamp.lte = filter.toTimestamp;
        }
      }

      const count = await this.prisma.userEvent.count({ where });

      logger.debug('Event count retrieved', { count, filter });

      return count;
    } catch (error) {
      logger.error('Failed to get event count', { filter, error: error.message });
      throw error;
    }
  }

  @traced('EventStoreService.deleteEventsByAggregateId')
  async deleteEventsByAggregateId(aggregateId: string): Promise<number> {
    try {
      const result = await this.prisma.userEvent.deleteMany({
        where: { aggregateId },
      });

      logger.info('Events deleted by aggregate ID', {
        aggregateId,
        count: result.count,
      });

      return result.count;
    } catch (error) {
      logger.error('Failed to delete events by aggregate ID', {
        aggregateId,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.archiveOldEvents')
  async archiveOldEvents(beforeDate: Date): Promise<number> {
    try {
      // In a real implementation, you might move events to an archive table
      // For now, we'll just delete them
      const result = await this.prisma.userEvent.deleteMany({
        where: {
          timestamp: { lt: beforeDate },
        },
      });

      logger.info('Old events archived', {
        beforeDate,
        count: result.count,
      });

      return result.count;
    } catch (error) {
      logger.error('Failed to archive old events', {
        beforeDate,
        error: error.message,
      });
      throw error;
    }
  }

  @traced('EventStoreService.validateEventSequence')
  async validateEventSequence(aggregateId: string): Promise<boolean> {
    try {
      const events = await this.getEventsByAggregateId(aggregateId);
      
      if (events.length === 0) {
        return true;
      }

      // Check if versions are sequential starting from 1
      for (let i = 0; i < events.length; i++) {
        if (events[i].aggregateVersion !== i + 1) {
          logger.warn('Event sequence validation failed', {
            aggregateId,
            expectedVersion: i + 1,
            actualVersion: events[i].aggregateVersion,
            eventId: events[i].id,
          });
          return false;
        }
      }

      logger.debug('Event sequence validation passed', {
        aggregateId,
        eventCount: events.length,
      });

      return true;
    } catch (error) {
      logger.error('Failed to validate event sequence', {
        aggregateId,
        error: error.message,
      });
      throw error;
    }
  }
}