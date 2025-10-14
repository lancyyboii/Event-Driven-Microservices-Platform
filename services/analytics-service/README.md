# Analytics Service

The Analytics Service is a Go-based microservice that provides real-time analytics, reporting, and data aggregation for the e-commerce platform. It consumes events from all other microservices via Kafka and stores aggregated analytics data in MongoDB.

## Features

- **Real-time Event Processing**: Consumes events from Kafka topics
- **Data Aggregation**: Pre-calculates metrics for performance
- **REST API**: Comprehensive analytics endpoints
- **GraphQL API**: Flexible query interface with GraphQL Playground
- **MongoDB Storage**: Efficient document-based storage for analytics data
- **Prometheus Metrics**: Built-in observability and monitoring
- **Distributed Tracing**: Jaeger integration for request tracing
- **Health Checks**: Kubernetes-ready health endpoints

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Kafka Topics  │───▶│ Event Consumer  │───▶│   MongoDB       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                                ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   REST API      │◀───│ Analytics       │───▶│ Aggregation     │
└─────────────────┘    │ Service         │    │ Service         │
                       └─────────────────┘    └─────────────────┘
┌─────────────────┐                │
│   GraphQL API   │◀───────────────┘
└─────────────────┘
```

## Event Sources

The service consumes events from the following topics:

- `user-events`: User registration, login, profile updates
- `product-events`: Product creation, updates, views
- `order-events`: Order creation, updates, completion, cancellation
- `payment-events`: Payment processing, success, failure
- `notification-events`: Notification delivery status

## Data Models

### Event Log
- Raw event storage with metadata
- Timestamp, service, event type, user ID
- Full event payload for audit trails

### User Analytics
- Total orders and spending per user
- Last activity tracking
- User behavior patterns

### Product Analytics
- View counts and conversion rates
- Revenue per product
- Performance metrics

### Order Analytics
- Order status tracking
- Processing times
- Revenue calculations

### Aggregated Metrics
- Pre-calculated hourly/daily metrics
- Performance optimization
- Historical trend data

## API Endpoints

### REST API

#### Analytics Overview
```
GET /api/v1/overview
```
Returns general platform analytics overview.

#### Event Logs
```
GET /api/v1/events?limit=50&skip=0&service=user-service&event_type=user_registered
```
Retrieve event logs with filtering and pagination.

#### User Analytics
```
GET /api/v1/users/{userId}/analytics
```
Get analytics for a specific user.

#### Product Analytics
```
GET /api/v1/products/{productId}/analytics
```
Get analytics for a specific product.

#### Order Analytics
```
GET /api/v1/orders/{orderId}/analytics
```
Get analytics for a specific order.

#### Revenue Metrics
```
GET /api/v1/metrics/revenue?period=daily&days=30
```
Get revenue metrics for specified period.

#### User Metrics
```
GET /api/v1/metrics/users?period=daily&days=30
```
Get user metrics for specified period.

#### Top Products
```
GET /api/v1/products/top?limit=10
```
Get top performing products.

#### Recent Orders
```
GET /api/v1/orders/recent?limit=20
```
Get recent orders.

#### Refresh Metrics
```
POST /api/v1/metrics/refresh?type=daily
```
Manually trigger metric recalculation.

#### Cached Metrics
```
GET /api/v1/metrics/cached?type=daily&period=2024-01-15
```
Get pre-calculated cached metrics.

### GraphQL API

Access GraphQL Playground at `/graphql` for interactive queries.

Example queries:

```graphql
query GetOverview {
  overview {
    totalUsers
    activeUsers
    totalOrders
    totalRevenue
    averageOrderValue
    conversionRate
  }
}

query GetUserAnalytics($userId: String!) {
  userAnalytics(userId: $userId) {
    totalOrders
    totalSpent
    lastActivity
  }
}

query GetRevenueMetrics($period: String, $days: Int) {
  revenueMetrics(period: $period, days: $days) {
    period
    totalRevenue
    orderCount
    averageOrder
    growth
  }
}
```

## Configuration

Environment variables:

```bash
# Service Configuration
SERVICE_NAME=analytics-service
PORT=8080
LOG_LEVEL=info
ENVIRONMENT=development

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017
MONGODB_DATABASE=analytics

# Kafka Configuration
KAFKA_BROKERS=localhost:9092
KAFKA_USER_TOPIC=user-events
KAFKA_PRODUCT_TOPIC=product-events
KAFKA_ORDER_TOPIC=order-events
KAFKA_PAYMENT_TOPIC=payment-events
KAFKA_NOTIFICATION_TOPIC=notification-events
KAFKA_CONSUMER_GROUP=analytics-service

# Redis Configuration (for caching)
REDIS_URL=redis://localhost:6379

# Observability
JAEGER_ENDPOINT=http://localhost:14268/api/traces
METRICS_PORT=9090
```

## Development

### Prerequisites

- Go 1.21+
- MongoDB
- Kafka
- Redis (optional, for caching)

### Running Locally

1. Install dependencies:
```bash
go mod download
```

2. Set environment variables or create `.env` file

3. Run the service:
```bash
go run cmd/main.go
```

### Building

```bash
go build -o analytics-service cmd/main.go
```

### Docker

Build image:
```bash
docker build -t analytics-service .
```

Run container:
```bash
docker run -p 8080:8080 -p 9090:9090 analytics-service
```

## Monitoring

### Health Check
```
GET /health
```

### Metrics
Prometheus metrics available at `:9090/metrics`:

- `analytics_http_requests_total`: HTTP request counter
- `analytics_http_request_duration_seconds`: Request duration histogram
- `analytics_active_connections`: Active connection gauge
- `analytics_events_processed_total`: Events processed counter
- `analytics_kafka_messages_consumed_total`: Kafka messages counter
- `analytics_database_operations_total`: Database operations counter

### Tracing
Distributed tracing with Jaeger integration. Traces include:
- HTTP request spans
- Database operation spans
- Kafka message processing spans
- Service-to-service communication

## Performance

### Aggregation Strategy
- Hourly aggregations run every hour
- Daily aggregations run every 24 hours
- Real-time metrics for immediate insights
- Cached results for frequently accessed data

### Scaling Considerations
- Horizontal scaling with multiple instances
- Kafka consumer group for load distribution
- MongoDB sharding for large datasets
- Redis caching for performance optimization

## Testing

Run tests:
```bash
go test ./...
```

Run with coverage:
```bash
go test -cover ./...
```

## Contributing

1. Follow Go coding standards
2. Add tests for new features
3. Update documentation
4. Ensure all checks pass

## License

This project is part of the Event-Driven Microservices Platform.