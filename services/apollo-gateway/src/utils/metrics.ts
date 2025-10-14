import client from 'prom-client';
import { config } from '../config';

// Create a Registry to register the metrics
const register = new client.Registry();

// Add a default label which is added to all metrics
register.setDefaultLabels({
  app: 'apollo-gateway',
  environment: config.environment,
});

// Enable the collection of default metrics
client.collectDefaultMetrics({ register });

// Custom metrics
export const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

export const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
  registers: [register],
});

export const graphqlRequestsTotal = new client.Counter({
  name: 'graphql_requests_total',
  help: 'Total number of GraphQL requests',
  labelNames: ['operation_name', 'operation_type'],
  registers: [register],
});

export const graphqlRequestDuration = new client.Histogram({
  name: 'graphql_request_duration_seconds',
  help: 'Duration of GraphQL requests in seconds',
  labelNames: ['operation_name', 'operation_type'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
  registers: [register],
});

export const graphqlErrorsTotal = new client.Counter({
  name: 'graphql_errors_total',
  help: 'Total number of GraphQL errors',
  labelNames: ['operation_name', 'operation_type', 'error_code'],
  registers: [register],
});

export const subgraphRequestsTotal = new client.Counter({
  name: 'subgraph_requests_total',
  help: 'Total number of requests to subgraphs',
  labelNames: ['subgraph_name', 'operation_name'],
  registers: [register],
});

export const subgraphRequestDuration = new client.Histogram({
  name: 'subgraph_request_duration_seconds',
  help: 'Duration of requests to subgraphs in seconds',
  labelNames: ['subgraph_name', 'operation_name'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
  registers: [register],
});

export const subgraphErrorsTotal = new client.Counter({
  name: 'subgraph_errors_total',
  help: 'Total number of errors from subgraphs',
  labelNames: ['subgraph_name', 'operation_name', 'error_code'],
  registers: [register],
});

export const activeConnections = new client.Gauge({
  name: 'active_connections',
  help: 'Number of active connections',
  registers: [register],
});

export const memoryUsage = new client.Gauge({
  name: 'memory_usage_bytes',
  help: 'Memory usage in bytes',
  labelNames: ['type'],
  registers: [register],
});

export const cpuUsage = new client.Gauge({
  name: 'cpu_usage_percent',
  help: 'CPU usage percentage',
  registers: [register],
});

export const rateLimitHits = new client.Counter({
  name: 'rate_limit_hits_total',
  help: 'Total number of rate limit hits',
  labelNames: ['ip_address'],
  registers: [register],
});

export const authenticationAttempts = new client.Counter({
  name: 'authentication_attempts_total',
  help: 'Total number of authentication attempts',
  labelNames: ['status'],
  registers: [register],
});

export const cacheHits = new client.Counter({
  name: 'cache_hits_total',
  help: 'Total number of cache hits',
  labelNames: ['cache_type'],
  registers: [register],
});

export const cacheMisses = new client.Counter({
  name: 'cache_misses_total',
  help: 'Total number of cache misses',
  labelNames: ['cache_type'],
  registers: [register],
});

// Function to get all metrics
export const getMetrics = async (): Promise<string> => {
  return register.metrics();
};

// Function to update memory usage metrics
export const updateMemoryMetrics = (): void => {
  const memUsage = process.memoryUsage();
  memoryUsage.set({ type: 'rss' }, memUsage.rss);
  memoryUsage.set({ type: 'heapTotal' }, memUsage.heapTotal);
  memoryUsage.set({ type: 'heapUsed' }, memUsage.heapUsed);
  memoryUsage.set({ type: 'external' }, memUsage.external);
};

// Function to update CPU usage metrics
export const updateCpuMetrics = (): void => {
  const cpuUsageData = process.cpuUsage();
  const cpuPercent = (cpuUsageData.user + cpuUsageData.system) / 1000000; // Convert to seconds
  cpuUsage.set(cpuPercent);
};

// Start collecting system metrics
setInterval(() => {
  updateMemoryMetrics();
  updateCpuMetrics();
}, 10000); // Update every 10 seconds

export { register };