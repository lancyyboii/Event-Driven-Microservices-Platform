import axios from 'axios';
import {
  Service,
  EventLog,
  Trace,
  Metric,
  AnalyticsOverview,
  RevenueMetrics,
  UserMetrics,
  ServiceHealth,
  KafkaMessage
} from '../types';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:4000';

// Create axios instance with default config
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add request interceptor for logging
api.interceptors.request.use(
  (config) => {
    console.log(`API Request: ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  (error) => {
    console.error('API Request Error:', error);
    return Promise.reject(error);
  }
);

// Add response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    console.error('API Response Error:', error);
    return Promise.reject(error);
  }
);

export const apiService = {
  // Service Health APIs
  async getServices(): Promise<Service[]> {
    const response = await api.get('/api/services');
    return response.data;
  },

  async getServiceHealth(serviceName: string): Promise<ServiceHealth> {
    const response = await api.get(`/api/services/${serviceName}/health`);
    return response.data;
  },

  // Analytics APIs
  async getAnalyticsOverview(): Promise<AnalyticsOverview> {
    const response = await api.get('/api/analytics/overview');
    return response.data;
  },

  async getRevenueMetrics(period: string = 'daily'): Promise<RevenueMetrics> {
    const response = await api.get(`/api/analytics/revenue?period=${period}`);
    return response.data;
  },

  async getUserMetrics(period: string = 'daily'): Promise<UserMetrics> {
    const response = await api.get(`/api/analytics/users?period=${period}`);
    return response.data;
  },

  // Event Stream APIs
  async getEventLogs(params?: {
    service?: string;
    eventType?: string;
    limit?: number;
    offset?: number;
    startTime?: string;
    endTime?: string;
  }): Promise<{ events: EventLog[]; total: number }> {
    const response = await api.get('/api/events', { params });
    return response.data;
  },

  async getEventById(eventId: string): Promise<EventLog> {
    const response = await api.get(`/api/events/${eventId}`);
    return response.data;
  },

  // Tracing APIs
  async getTraces(params?: {
    service?: string;
    operation?: string;
    limit?: number;
    lookback?: string;
    minDuration?: number;
    maxDuration?: number;
  }): Promise<Trace[]> {
    const response = await api.get('/api/traces', { params });
    return response.data;
  },

  async getTraceById(traceId: string): Promise<Trace> {
    const response = await api.get(`/api/traces/${traceId}`);
    return response.data;
  },

  // Metrics APIs
  async getMetrics(params?: {
    metric?: string;
    service?: string;
    start?: string;
    end?: string;
    step?: string;
  }): Promise<Metric[]> {
    const response = await api.get('/api/metrics', { params });
    return response.data;
  },

  async getServiceMetrics(serviceName: string): Promise<{
    cpu: Metric[];
    memory: Metric[];
    requests: Metric[];
    errors: Metric[];
  }> {
    const response = await api.get(`/api/metrics/services/${serviceName}`);
    return response.data;
  },

  // Kafka APIs
  async getKafkaTopics(): Promise<string[]> {
    const response = await api.get('/api/kafka/topics');
    return response.data;
  },

  async getKafkaMessages(topic: string, params?: {
    partition?: number;
    offset?: number;
    limit?: number;
  }): Promise<KafkaMessage[]> {
    const response = await api.get(`/api/kafka/topics/${topic}/messages`, { params });
    return response.data;
  },

  // System APIs
  async getSystemStatus(): Promise<{
    services: Service[];
    kafka: { status: string; topics: number };
    mongodb: { status: string; collections: number };
    redis: { status: string; memory: string };
  }> {
    const response = await api.get('/api/system/status');
    return response.data;
  },
};

export default apiService;