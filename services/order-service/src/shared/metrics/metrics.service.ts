import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as promClient from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly register: promClient.Registry;
  private readonly httpRequestDuration: promClient.Histogram<string>;
  private readonly httpRequestTotal: promClient.Counter<string>;
  private readonly orderTotal: promClient.Counter<string>;
  private readonly orderStatusGauge: promClient.Gauge<string>;
  private readonly eventPublishedTotal: promClient.Counter<string>;
  private readonly databaseOperationDuration: promClient.Histogram<string>;

  constructor(private configService: ConfigService) {
    this.register = new promClient.Registry();

    // Default metrics
    promClient.collectDefaultMetrics({
      register: this.register,
      prefix: 'order_service_',
    });

    // HTTP metrics
    this.httpRequestDuration = new promClient.Histogram({
      name: 'order_service_http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
      registers: [this.register],
    });

    this.httpRequestTotal = new promClient.Counter({
      name: 'order_service_http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.register],
    });

    // Business metrics
    this.orderTotal = new promClient.Counter({
      name: 'order_service_orders_total',
      help: 'Total number of orders',
      labelNames: ['status', 'user_id'],
      registers: [this.register],
    });

    this.orderStatusGauge = new promClient.Gauge({
      name: 'order_service_orders_by_status',
      help: 'Number of orders by status',
      labelNames: ['status'],
      registers: [this.register],
    });

    // Event metrics
    this.eventPublishedTotal = new promClient.Counter({
      name: 'order_service_events_published_total',
      help: 'Total number of events published',
      labelNames: ['event_type', 'topic'],
      registers: [this.register],
    });

    // Database metrics
    this.databaseOperationDuration = new promClient.Histogram({
      name: 'order_service_database_operation_duration_seconds',
      help: 'Duration of database operations in seconds',
      labelNames: ['operation', 'table'],
      buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 3, 5],
      registers: [this.register],
    });
  }

  initialize(): void {
    // Any initialization logic if needed
  }

  getMetrics(): Promise<string> {
    return this.register.metrics();
  }

  recordHttpRequest(method: string, route: string, statusCode: number, duration: number): void {
    this.httpRequestDuration
      .labels(method, route, statusCode.toString())
      .observe(duration);

    this.httpRequestTotal
      .labels(method, route, statusCode.toString())
      .inc();
  }

  recordOrderCreated(status: string, userId: string): void {
    this.orderTotal.labels(status, userId).inc();
  }

  updateOrderStatusCount(status: string, count: number): void {
    this.orderStatusGauge.labels(status).set(count);
  }

  recordEventPublished(eventType: string, topic: string): void {
    this.eventPublishedTotal.labels(eventType, topic).inc();
  }

  recordDatabaseOperation(operation: string, table: string, duration: number): void {
    this.databaseOperationDuration
      .labels(operation, table)
      .observe(duration);
  }

  // Custom metrics for order service
  recordOrderProcessingTime(duration: number): void {
    const orderProcessingTime = new promClient.Histogram({
      name: 'order_service_order_processing_duration_seconds',
      help: 'Duration of order processing in seconds',
      buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
      registers: [this.register],
    });

    orderProcessingTime.observe(duration);
  }

  recordSagaExecution(sagaType: string, status: 'success' | 'failure', duration: number): void {
    const sagaExecutionDuration = new promClient.Histogram({
      name: 'order_service_saga_execution_duration_seconds',
      help: 'Duration of saga execution in seconds',
      labelNames: ['saga_type', 'status'],
      buckets: [0.1, 0.5, 1, 2, 5, 10, 30, 60],
      registers: [this.register],
    });

    sagaExecutionDuration.labels(sagaType, status).observe(duration);
  }

  recordCommandExecution(commandType: string, status: 'success' | 'failure'): void {
    const commandExecutionTotal = new promClient.Counter({
      name: 'order_service_commands_executed_total',
      help: 'Total number of commands executed',
      labelNames: ['command_type', 'status'],
      registers: [this.register],
    });

    commandExecutionTotal.labels(commandType, status).inc();
  }

  recordQueryExecution(queryType: string, duration: number): void {
    const queryExecutionDuration = new promClient.Histogram({
      name: 'order_service_queries_duration_seconds',
      help: 'Duration of query execution in seconds',
      labelNames: ['query_type'],
      buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1],
      registers: [this.register],
    });

    queryExecutionDuration.labels(queryType).observe(duration);
  }
}