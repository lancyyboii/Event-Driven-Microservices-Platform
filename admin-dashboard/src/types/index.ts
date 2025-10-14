export interface Service {
  name: string;
  status: 'healthy' | 'unhealthy' | 'unknown';
  url: string;
  version: string;
  uptime: number;
  lastHealthCheck: string;
  responseTime: number;
  errorRate: number;
}

export interface EventLog {
  id: string;
  timestamp: string;
  service: string;
  eventType: string;
  type: string;
  level: string;
  message: string;
  data: any;
  metadata?: Record<string, any>;
  userId?: string;
  traceId?: string;
  spanId?: string;
}

export interface Trace {
  traceId: string;
  spans: Span[];
  duration: number;
  startTime: string;
  endTime: string;
  services: string[];
  status: 'success' | 'error';
}

export interface Span {
  spanId: string;
  parentSpanId?: string;
  operationName: string;
  service: string;
  startTime: string;
  duration: number;
  tags: Record<string, any>;
  logs: SpanLog[];
  status: 'success' | 'error';
}

export interface SpanLog {
  timestamp: string;
  fields: Record<string, any>;
}

export interface Metric {
  name: string;
  value: number;
  timestamp: string;
  labels: Record<string, string>;
}

export interface AnalyticsOverview {
  totalUsers: number;
  activeUsers: number;
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  conversionRate: number;
  topProducts: ProductSummary[];
  recentOrders: OrderSummary[];
  revenueGrowth: number;
  userGrowth: number;
}

export interface ProductSummary {
  id: string;
  name: string;
  views: number;
  orders: number;
  revenue: number;
}

export interface OrderSummary {
  id: string;
  userId: string;
  total: number;
  status: string;
  createdAt: string;
}

export interface RevenueMetrics {
  period: string;
  totalRevenue: number;
  orderCount: number;
  averageOrderValue: number;
  data: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
}

export interface UserMetrics {
  period: string;
  newUsers: number;
  activeUsers: number;
  retentionRate: number;
  data: Array<{
    date: string;
    newUsers: number;
    activeUsers: number;
  }>;
}

export interface KafkaMessage {
  topic: string;
  partition: number;
  offset: number;
  key: string;
  value: any;
  timestamp: string;
  headers: Record<string, string>;
}

export interface ServiceHealth {
  service: string;
  status: 'up' | 'down' | 'degraded';
  checks: HealthCheck[];
  timestamp: string;
}

export interface HealthCheck {
  name: string;
  status: 'pass' | 'fail' | 'warn';
  message?: string;
  duration: number;
}