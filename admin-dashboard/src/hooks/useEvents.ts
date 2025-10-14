import { useState, useEffect, useCallback } from 'react';
import { useQuery, useInfiniteQuery } from 'react-query';
import { EventLog } from '../types';
import apiService from '../services/api';
import webSocketService from '../services/websocket';

interface UseEventsOptions {
  service?: string;
  eventType?: string;
  search?: string;
  type?: string;
  level?: string;
  page?: number;
  limit?: number;
  realTime?: boolean;
}

export const useEvents = (options: UseEventsOptions = {}) => {
  const { service, eventType, limit = 50, realTime = true } = options;
  const [realtimeEvents, setRealtimeEvents] = useState<EventLog[]>([]);

  const {
    data,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch
  } = useInfiniteQuery(
    ['events', service, eventType, limit],
    ({ pageParam = 0 }) => 
      apiService.getEventLogs({
        service,
        eventType,
        limit,
        offset: pageParam * limit,
      }),
    {
      getNextPageParam: (lastPage, allPages) => {
        const totalFetched = allPages.length * limit;
        return totalFetched < lastPage.total ? allPages.length : undefined;
      },
      staleTime: 30000,
    }
  );

  // Subscribe to real-time events
  useEffect(() => {
    if (!realTime) return;

    const handleNewEvent = (event: EventLog) => {
      // Filter events based on options
      if (service && event.service !== service) return;
      if (eventType && event.eventType !== eventType) return;

      setRealtimeEvents(prev => [event, ...prev.slice(0, 99)]); // Keep last 100 events
    };

    if (service) {
      webSocketService.subscribeToEventsByService(service, handleNewEvent);
    } else {
      webSocketService.subscribeToEvents(handleNewEvent);
    }

    return () => {
      if (service) {
        webSocketService.unsubscribeFromEventsByService(service);
      } else {
        webSocketService.unsubscribeFromEvents();
      }
    };
  }, [service, eventType, realTime]);

  // Combine fetched events with real-time events
  const allEvents = useCallback(() => {
    const fetchedEvents = data?.pages.flatMap(page => page.events) || [];
    
    // Merge real-time events with fetched events, avoiding duplicates
    const eventIds = new Set(fetchedEvents.map(e => e.id));
    const uniqueRealtimeEvents = realtimeEvents.filter(e => !eventIds.has(e.id));
    
    return [...uniqueRealtimeEvents, ...fetchedEvents];
  }, [data, realtimeEvents]);

  const getEventsByService = useCallback((serviceName: string) => {
    return allEvents().filter(event => event.service === serviceName);
  }, [allEvents]);

  const getEventsByType = useCallback((type: string) => {
    return allEvents().filter(event => event.eventType === type);
  }, [allEvents]);

  const getEventsInTimeRange = useCallback((startTime: string, endTime: string) => {
    const start = new Date(startTime);
    const end = new Date(endTime);
    
    return allEvents().filter(event => {
      const eventTime = new Date(event.timestamp);
      return eventTime >= start && eventTime <= end;
    });
  }, [allEvents]);

  const getEventStats = useCallback(() => {
    const events = allEvents();
    const stats = {
      total: events.length,
      byService: {} as Record<string, number>,
      byType: {} as Record<string, number>,
      recentCount: 0,
    };

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    events.forEach(event => {
      // Count by service
      stats.byService[event.service] = (stats.byService[event.service] || 0) + 1;
      
      // Count by type
      stats.byType[event.eventType] = (stats.byType[event.eventType] || 0) + 1;
      
      // Count recent events (last hour)
      if (new Date(event.timestamp) > oneHourAgo) {
        stats.recentCount++;
      }
    });

    return stats;
  }, [allEvents]);

  const clearRealtimeEvents = useCallback(() => {
    setRealtimeEvents([]);
  }, []);

  const stats = getEventStats();
  
  return {
    events: allEvents(),
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
    realtimeEvents,
    totalEvents: stats.total,
    eventsByType: stats.byType,
    eventsByService: stats.byService,
    averageProcessingTime: 0, // Placeholder - would need processing time data
    getEventsByService,
    getEventsByType,
    getEventsInTimeRange,
    getEventStats,
    clearRealtimeEvents,
  };
};

export const useEventById = (eventId: string) => {
  const {
    data: event,
    isLoading,
    error,
    refetch
  } = useQuery<EventLog>(
    ['event', eventId],
    () => apiService.getEventById(eventId),
    {
      enabled: !!eventId,
      staleTime: 60000, // Events don't change, cache for 1 minute
    }
  );

  return {
    event,
    isLoading,
    error,
    refetch,
  };
};