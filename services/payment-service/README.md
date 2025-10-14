# Payment Service

A robust, event-driven payment processing microservice built with Go, Gin, and PostgreSQL. This service handles payment processing, refunds, payment method management, and integrates with external payment gateways.

## Features

### 🔐 Payment Processing
- **Secure Payment Handling**: PCI-compliant payment processing with tokenization
- **Multiple Payment Methods**: Support for cards, bank transfers, and digital wallets
- **Payment Intent Management**: Create, capture, and cancel payment intents
- **Transaction Tracking**: Comprehensive transaction history and status tracking
- **Automatic Retries**: Built-in retry mechanisms for failed payments

### 💰 Refund Management
- **Partial & Full Refunds**: Support for both partial and full refund processing
- **Refund Validation**: Automatic validation to prevent over-refunding
- **Refund Tracking**: Complete audit trail for all refund operations
- **Gateway Integration**: Seamless integration with payment gateway refund APIs

### 💳 Payment Method Management
- **Secure Card Storage**: Tokenized card storage with PCI compliance
- **Multiple Cards**: Users can store multiple payment methods
- **Default Payment Method**: Set and manage default payment methods
- **Card Validation**: Real-time card validation and brand detection

### 🔄 Event-Driven Architecture
- **NATS Integration**: Publish and consume events via NATS Streaming
- **Event Publishing**: Emit events for payment lifecycle changes
- **Event Consumption**: React to order and user events from other services
- **Reliable Messaging**: Durable subscriptions and acknowledgments

### 📊 Analytics & Monitoring
- **Payment Statistics**: Comprehensive payment analytics and reporting
- **Real-time Metrics**: Prometheus metrics for monitoring
- **Health Checks**: Built-in health check endpoints
- **Structured Logging**: JSON-structured logging with correlation IDs

### 🛡️ Security & Compliance
- **JWT Authentication**: Secure API access with JWT tokens
- **Rate Limiting**: Configurable rate limiting per user and IP
- **CORS Support**: Cross-origin resource sharing configuration
- **Security Headers**: Comprehensive security headers
- **Input Validation**: Strict input validation and sanitization

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   API Gateway   │────│  Payment Service │────│   PostgreSQL    │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │
                                │
                       ┌────────┴────────┐
                       │                 │
                ┌──────▼──────┐   ┌──────▼──────┐
                │    NATS     │   │   Gateway   │
                │  Streaming  │   │  (Simulated)│
                └─────────────┘   └─────────────┘
```

## Configuration

The service is configured via environment variables. Copy `.env.example` to `.env` and adjust the values:

### Server Configuration
```env
PORT=8003
GIN_MODE=release
ENVIRONMENT=production
```

### Database Configuration
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=payment_db
DB_USER=payment_user
DB_PASSWORD=payment_password
DB_SSL_MODE=require
```

### JWT Configuration
```env
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=24h
```

### NATS Configuration
```env
NATS_URL=nats://localhost:4222
NATS_CLUSTER_ID=payment-cluster
NATS_CLIENT_ID=payment-service
```

### Payment Gateway Configuration
```env
PAYMENT_GATEWAY_URL=https://api.paymentgateway.com
PAYMENT_GATEWAY_SECRET_KEY=your-gateway-secret
PAYMENT_GATEWAY_WEBHOOK_SECRET=your-webhook-secret
PAYMENT_TIMEOUT=30s
```

## API Endpoints

### GraphQL Endpoint
- **POST** `/graphql` - GraphQL API for payment operations

### REST API Endpoints

#### Payments
- **POST** `/api/v1/payments` - Create a new payment
- **GET** `/api/v1/payments/:id` - Get payment by ID
- **GET** `/api/v1/payments/order/:orderId` - Get payments by order ID
- **GET** `/api/v1/payments/user/:userId` - Get user's payments
- **POST** `/api/v1/payments/:id/process` - Process a payment
- **POST** `/api/v1/payments/:id/cancel` - Cancel a payment

#### Refunds
- **POST** `/api/v1/refunds` - Create a refund
- **GET** `/api/v1/refunds/payment/:paymentId` - Get refunds by payment ID

#### Payment Methods
- **POST** `/api/v1/payment-methods` - Add payment method
- **GET** `/api/v1/payment-methods/user/:userId` - Get user's payment methods
- **DELETE** `/api/v1/payment-methods/:id` - Remove payment method
- **PUT** `/api/v1/payment-methods/:id/default` - Set default payment method

#### Analytics
- **GET** `/api/v1/analytics/payments` - Get payment statistics

#### System
- **GET** `/health` - Health check endpoint
- **GET** `/metrics` - Prometheus metrics

## GraphQL Schema

### Types
```graphql
type Payment {
  id: ID!
  orderId: ID!
  userId: ID!
  amount: Float!
  currency: String!
  status: PaymentStatus!
  method: PaymentMethod!
  description: String
  createdAt: DateTime!
  updatedAt: DateTime!
  transactions: [Transaction!]!
  refunds: [Refund!]!
}

type Transaction {
  id: ID!
  paymentId: ID!
  type: TransactionType!
  amount: Float!
  status: TransactionStatus!
  createdAt: DateTime!
}

type Refund {
  id: ID!
  paymentId: ID!
  amount: Float!
  reason: String!
  status: RefundStatus!
  createdAt: DateTime!
}
```

### Queries
```graphql
type Query {
  payment(id: ID!): Payment
  payments(userId: ID!, limit: Int, offset: Int): [Payment!]!
  paymentsByOrder(orderId: ID!): [Payment!]!
}
```

### Mutations
```graphql
type Mutation {
  createPayment(input: CreatePaymentInput!): Payment!
  processPayment(id: ID!): Payment!
  cancelPayment(id: ID!): Payment!
  createRefund(input: CreateRefundInput!): Refund!
}
```

## Events

### Published Events
- `payment.created` - When a payment is created
- `payment.completed` - When a payment is successfully processed
- `payment.failed` - When a payment fails
- `payment.cancelled` - When a payment is cancelled
- `refund.created` - When a refund is created
- `payment_method.added` - When a payment method is added
- `payment_method.removed` - When a payment method is removed

### Consumed Events
- `order.created` - React to new orders
- `order.updated` - React to order updates
- `order.cancelled` - React to order cancellations
- `user.created` - React to new user registrations
- `user.updated` - React to user profile updates

## Development

### Prerequisites
- Go 1.21+
- PostgreSQL 13+
- NATS Streaming Server
- Docker (optional)

### Local Setup
1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd services/payment-service
   ```

2. **Install dependencies**
   ```bash
   go mod download
   ```

3. **Set up environment**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Run database migrations**
   ```bash
   go run cmd/server/main.go
   ```

5. **Start the service**
   ```bash
   go run cmd/server/main.go
   ```

### Testing
```bash
# Run all tests
go test ./...

# Run tests with coverage
go test -cover ./...

# Run specific test package
go test ./internal/service
```

### Building
```bash
# Build for current platform
go build -o payment-service cmd/server/main.go

# Build for Linux
GOOS=linux GOARCH=amd64 go build -o payment-service-linux cmd/server/main.go
```

## Docker

### Build Image
```bash
docker build -t payment-service:latest .
```

### Run Container
```bash
docker run -d \
  --name payment-service \
  -p 8003:8003 \
  -e DB_HOST=host.docker.internal \
  -e NATS_URL=nats://host.docker.internal:4222 \
  payment-service:latest
```

### Docker Compose
```yaml
version: '3.8'
services:
  payment-service:
    build: .
    ports:
      - "8003:8003"
    environment:
      - DB_HOST=postgres
      - NATS_URL=nats://nats:4222
    depends_on:
      - postgres
      - nats
```

## Monitoring

### Health Checks
The service provides health check endpoints:
- `/health` - Basic health status
- `/health/ready` - Readiness probe
- `/health/live` - Liveness probe

### Metrics
Prometheus metrics are available at `/metrics`:
- `payment_requests_total` - Total payment requests
- `payment_duration_seconds` - Payment processing duration
- `payment_status_total` - Payment status counts
- `refund_requests_total` - Total refund requests

### Logging
Structured JSON logging with fields:
- `timestamp` - ISO 8601 timestamp
- `level` - Log level (info, warn, error)
- `message` - Log message
- `request_id` - Correlation ID
- `user_id` - User identifier
- `payment_id` - Payment identifier

## Security

### Authentication
- JWT-based authentication for all protected endpoints
- Token validation with configurable expiration
- Support for both required and optional authentication

### Authorization
- Role-based access control
- User ownership validation for resources
- Admin-only endpoints for sensitive operations

### Data Protection
- PCI-compliant card data handling
- Tokenization of sensitive payment information
- Encrypted data storage
- Secure communication with payment gateways

### Rate Limiting
- Configurable rate limits per user and IP
- Sliding window rate limiting
- Graceful degradation under load

## Payment Gateway Integration

### Simulated Gateway
The service includes a simulated payment gateway for development and testing:
- Realistic payment processing simulation
- Configurable success/failure rates
- Webhook simulation
- Card validation and tokenization

### Real Gateway Integration
To integrate with a real payment gateway:
1. Implement the `PaymentGateway` interface
2. Update the gateway configuration
3. Handle gateway-specific webhooks
4. Implement proper error handling

## Troubleshooting

### Common Issues

**Database Connection Failed**
```bash
# Check database connectivity
pg_isready -h localhost -p 5432

# Verify credentials
psql -h localhost -p 5432 -U payment_user -d payment_db
```

**NATS Connection Failed**
```bash
# Check NATS server status
nats-server --version

# Test connection
nats pub test "hello world"
```

**Payment Processing Errors**
- Check gateway configuration
- Verify webhook endpoints
- Review payment gateway logs
- Validate card information format

### Debugging
Enable debug logging:
```env
LOG_LEVEL=debug
GIN_MODE=debug
```

### Performance Tuning
- Adjust database connection pool settings
- Configure appropriate timeouts
- Monitor memory usage and garbage collection
- Optimize database queries and indexes

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass
6. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.