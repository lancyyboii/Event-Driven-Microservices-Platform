# Apollo Gateway

A GraphQL Federation Gateway that aggregates schemas from multiple microservices into a unified GraphQL API.

## Features

- **Apollo Federation**: Aggregates GraphQL schemas from multiple subgraphs
- **Authentication & Authorization**: JWT-based auth with role and permission checks
- **Rate Limiting**: Configurable rate limiting and request throttling
- **Monitoring**: Prometheus metrics, structured logging, and health checks
- **Security**: Helmet security headers, CORS, request validation
- **Performance**: Response compression, request timeouts, connection pooling

## Architecture

The gateway acts as a single entry point for all GraphQL operations, federating requests to the appropriate microservices:

```
Client → Apollo Gateway → [User Service, Order Service, Product Service, Payment Service, Notification Service, Analytics Service]
```

## Configuration

Configuration is managed through environment variables:

```bash
# Server Configuration
PORT=4000
NODE_ENV=development

# JWT Configuration
JWT_SECRET=your-jwt-secret
JWT_EXPIRES_IN=24h

# Service URLs
USER_SERVICE_URL=http://localhost:3001
ORDER_SERVICE_URL=http://localhost:3002
PRODUCT_SERVICE_URL=http://localhost:3003
PAYMENT_SERVICE_URL=http://localhost:3004
NOTIFICATION_SERVICE_URL=http://localhost:3005
ANALYTICS_SERVICE_URL=http://localhost:3006

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100

# CORS
CORS_ORIGINS=http://localhost:3000,http://localhost:8080
CORS_CREDENTIALS=true

# GraphQL
GRAPHQL_INTROSPECTION=true
GRAPHQL_PLAYGROUND=true
GRAPHQL_MAX_DEPTH=10

# Gateway
GATEWAY_POLL_INTERVAL_MS=30000
```

## API Endpoints

### GraphQL
- `POST /graphql` - Main GraphQL endpoint
- `GET /graphql` - GraphQL Playground (development only)

### Health & Monitoring
- `GET /health` - Basic health check
- `GET /health/detailed` - Detailed health with subgraph status
- `GET /ready` - Kubernetes readiness probe
- `GET /live` - Kubernetes liveness probe
- `GET /metrics` - Prometheus metrics
- `GET /schemas` - Subgraph schema information
- `GET /info` - Gateway configuration info

## Authentication

The gateway supports JWT-based authentication with the following roles:

- **admin**: Full access to all operations
- **manager**: Read/write access to most resources
- **user**: Limited access to user-owned resources
- **guest**: Read-only access to public resources

### Headers

```bash
Authorization: Bearer <jwt-token>
X-Correlation-ID: <optional-correlation-id>
```

## Development

### Prerequisites

- Node.js 18+
- npm or yarn
- Running microservices (User, Order, Product, Payment, Notification, Analytics)

### Setup

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Start in development mode
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

### Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build TypeScript to JavaScript
- `npm start` - Start production server
- `npm run lint` - Run ESLint
- `npm run lint:fix` - Fix ESLint issues
- `npm test` - Run tests
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage

## Docker

### Build Image

```bash
docker build -t apollo-gateway .
```

### Run Container

```bash
docker run -p 4000:4000 \
  -e JWT_SECRET=your-secret \
  -e USER_SERVICE_URL=http://user-service:3001 \
  apollo-gateway
```

### Docker Compose

```yaml
version: '3.8'
services:
  apollo-gateway:
    build: .
    ports:
      - "4000:4000"
    environment:
      - JWT_SECRET=your-jwt-secret
      - USER_SERVICE_URL=http://user-service:3001
      - ORDER_SERVICE_URL=http://order-service:3002
    depends_on:
      - user-service
      - order-service
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:4000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

## Monitoring

### Metrics

The gateway exposes Prometheus metrics at `/metrics`:

- `http_requests_total` - Total HTTP requests
- `http_request_duration_seconds` - HTTP request duration
- `graphql_requests_total` - Total GraphQL requests
- `graphql_errors_total` - Total GraphQL errors
- `subgraph_requests_total` - Subgraph requests
- `rate_limit_hits_total` - Rate limit violations
- `active_connections` - Current active connections

### Logging

Structured JSON logging with correlation IDs:

```json
{
  "level": "info",
  "time": "2024-01-15T10:30:00.000Z",
  "msg": "GraphQL operation completed",
  "correlationId": "req-123",
  "operationName": "GetUser",
  "duration": 150,
  "userId": "user-456"
}
```

### Health Checks

- **Basic Health** (`/health`): Service status
- **Detailed Health** (`/health/detailed`): Includes subgraph health
- **Readiness** (`/ready`): Ready to serve traffic
- **Liveness** (`/live`): Process is alive

## Security

### Rate Limiting

- 100 requests per 15 minutes per IP
- Gradual slowdown after 50 requests
- Configurable limits per environment

### Security Headers

- Content Security Policy
- HSTS (HTTPS Strict Transport Security)
- X-Frame-Options
- X-Content-Type-Options
- Referrer Policy

### Request Validation

- Request size limits (10MB default)
- Query depth limits (10 levels default)
- Request timeouts (30s default)

## Federation

### Subgraph Integration

The gateway automatically discovers and composes schemas from:

1. **User Service** - User management and authentication
2. **Order Service** - Order processing and management
3. **Product Service** - Product catalog and inventory
4. **Payment Service** - Payment processing
5. **Notification Service** - Email and SMS notifications
6. **Analytics Service** - Analytics and reporting

### Entity Resolution

Supports Apollo Federation entity resolution for cross-service relationships:

```graphql
type User @key(fields: "id") {
  id: ID!
  orders: [Order!]! # Resolved from Order Service
}

type Order @key(fields: "id") {
  id: ID!
  user: User! # Resolved from User Service
}
```

## Troubleshooting

### Common Issues

1. **Subgraph Unavailable**
   - Check service URLs in configuration
   - Verify network connectivity
   - Check subgraph health endpoints

2. **Authentication Errors**
   - Verify JWT secret configuration
   - Check token expiration
   - Validate user roles and permissions

3. **Rate Limiting**
   - Adjust rate limit configuration
   - Implement request queuing
   - Use authentication to increase limits

### Debug Mode

Enable debug logging:

```bash
NODE_ENV=development
LOG_LEVEL=debug
```

### Health Monitoring

Monitor subgraph health:

```bash
curl http://localhost:4000/health/detailed
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Run linting and tests
6. Submit a pull request

## License

MIT License - see LICENSE file for details