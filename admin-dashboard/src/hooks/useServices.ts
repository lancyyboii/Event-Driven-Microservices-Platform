import { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from 'react-query';
import { Service, ServiceHealth } from '../types';
import apiService from '../services/api';
import webSocketService from '../services/websocket';

export const useServices = () => {
  const queryClient = useQueryClient();

  const {
    data: services,
    isLoading,
    error,
    refetch
  } = useQuery<Service[]>('services', apiService.getServices, {
    refetchInterval: 30000, // Refetch every 30 seconds
    staleTime: 10000, // Consider data stale after 10 seconds
  });

  // Subscribe to real-time health updates
  useEffect(() => {
    const handleHealthUpdate = (health: ServiceHealth) => {
      queryClient.setQueryData<Service[]>('services', (oldServices: Service[] | undefined) => {
        if (!oldServices) return [];
        
        return oldServices.map(service => 
          service.name === health.service 
            ? { 
                ...service, 
                status: health.status === 'up' ? 'healthy' : 
                        health.status === 'down' ? 'unhealthy' : 'unknown',
                lastHealthCheck: health.timestamp 
              }
            : service
        );
      });
    };

    webSocketService.subscribeToHealthUpdates(handleHealthUpdate);

    return () => {
      webSocketService.unsubscribeFromHealthUpdates();
    };
  }, [queryClient]);

  const getServiceByName = useCallback((name: string): Service | undefined => {
    return services?.find(service => service.name === name);
  }, [services]);

  const getHealthyServices = useCallback((): Service[] => {
    return services?.filter(service => service.status === 'healthy') || [];
  }, [services]);

  const getUnhealthyServices = useCallback((): Service[] => {
    return services?.filter(service => service.status === 'unhealthy') || [];
  }, [services]);

  const getServiceStats = useCallback(() => {
    if (!services) return { total: 0, healthy: 0, unhealthy: 0, unknown: 0 };

    return services.reduce(
      (stats, service) => {
        stats.total++;
        stats[service.status]++;
        return stats;
      },
      { total: 0, healthy: 0, unhealthy: 0, unknown: 0 }
    );
  }, [services]);

  return {
    services: services || [],
    isLoading,
    error,
    refetch,
    getServiceByName,
    getHealthyServices,
    getUnhealthyServices,
    getServiceStats,
  };
};

export const useServiceHealth = (serviceName: string) => {
  const {
    data: health,
    isLoading,
    error,
    refetch
  } = useQuery<ServiceHealth>(
    ['service-health', serviceName],
    () => apiService.getServiceHealth(serviceName),
    {
      enabled: !!serviceName,
      refetchInterval: 15000, // Refetch every 15 seconds
      staleTime: 5000,
    }
  );

  return {
    health,
    isLoading,
    error,
    refetch,
  };
};