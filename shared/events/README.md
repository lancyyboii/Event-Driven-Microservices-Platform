# Shared Events Library

A comprehensive event-driven architecture library for microservices with built-in distributed tracing support.

## Features

- **Standardized Event Structure**: Consistent domain event format across all services
- **Kafka Integration**: High-performance event publishing and consuming
- **Distributed Tracing**: Built-in Jaeger tracing for event flow visibility
- **Type Safety**: Strongly typed event definitions for Go and TypeScript
- **Event Validation**: Automatic validation of event structure and content
- **Correlation & Causation**: Built-in support for event correlation and causation tracking

## Architecture

### Event Types

The library supports the following domain events:

- **User Events**: `user.created`, `user.updated`, `user.deleted`, etc.
- **Order Events**: `order.created`, `order.updated`, `order.completed`, etc.
- **Product Events**: `product.created`, `product.updated`, `inventory.updated`, etc.
- **Payment Events**: `payment.created`, `payment.completed`, `payment.failed`, etc.
- **Notification Events**: `notification.created`, `notification.sent`, etc.
- **Analytics Events**: `analytics.page_view`, `analytics.user_action`, etc.

### Event Structure

All events follow a consistent structure:

```typescript
interface BaseEvent {
  id: string;
  type: string;
  source: string;
  subject: string;
  time: Date;
  dataVersion: string;
  data: any;
  metadata: EventMetadata;
  correlationId?: string;
  causationId?: string;
}
```

## Usage

### TypeScript

```typescript
import { 
  createUserEvent, 
  UserEventType, 
  KafkaEventPublisher 
} from '@platform/shared-events';

// Create an event
const userEvent = createUserEvent(
  UserEventType.USER_CREATED,
  'user-service',
  'user.123',
  {
    userId: '123',
    email: 'user@example.com',
    firstName: 'John',
    lastName: 'Doe',
    createdAt: new Date(),
    updatedAt: new Date()
  }
);

// Publish event
const publisher = new KafkaEventPublisher(config);
await publisher.publishEvent('users', userEvent);
```

### Go

```go
import (
    "github.com/platform/shared-events"
    "github.com/platform/shared-events/kafka"
)

// Create an event
userData := events.UserEventData{
    UserID:    "123",
    Email:     "user@example.com",
    FirstName: "John",
    LastName:  "Doe",
    CreatedAt: time.Now(),
    UpdatedAt: time.Now(),
}

userEvent := events.CreateUserEvent(
    events.UserCreated,
    "user-service",
    "user.123",
    userData,
)

// Publish event
publisher := kafka.NewPublisher(config, logger)
err := publisher.PublishEvent("users", userEvent)
```

## Configuration

### TypeScript Configuration

```typescript
const config: KafkaPublisherConfig = {
  brokers: ['localhost:9092'],
  clientId: 'my-service',
  schemaRegistryUrl: 'http://localhost:8081',
  retries: 3,
  retryDelayMs: 300,
  batchSize: 16384,
  compression: 'gzip'
};
```

### Go Configuration

```go
config := kafka.PublisherConfig{
    Brokers:      []string{"localhost:9092"},
    ClientID:     "my-service",
    Retries:      3,
    RetryDelayMs: 300,
    BatchSize:    100,
    Compression:  kafka.Snappy,
}
```

## Event Consumption

### TypeScript Consumer

```typescript
import { KafkaEventConsumer } from '@platform/shared-events';

const consumer = new KafkaEventConsumer(config);

consumer.subscribe('users', async (event) => {
  console.log('Received event:', event);
  // Handle event
});

await consumer.start();
```

### Go Consumer

```go
import "github.com/platform/shared-events/kafka"

consumer := kafka.NewConsumer(config, logger)

// Register event handler
consumer.RegisterHandler(&MyEventHandler{})

// Start consuming
ctx := context.Background()
err := consumer.Start(ctx)
```

## Tracing Integration

The library automatically integrates with Jaeger for distributed tracing:

```typescript
// TypeScript
import { initializeTracing } from '@platform/shared-events';

await initializeTracing({
  serviceName: 'my-service',
  jaegerEndpoint: 'http://localhost:14268/api/traces'
});
```

```go
// Go
import "github.com/platform/shared-events/utils"

tracer, closer, err := utils.InitializeTracing(utils.TracingConfig{
    ServiceName:    "my-service",
    JaegerEndpoint: "http://localhost:14268/api/traces",
}, logger)
defer closer.Close()
```

## Event Validation

All events are automatically validated before publishing:

```typescript
// TypeScript
import { validateEvent } from '@platform/shared-events';

const isValid = validateEvent(event);
```

```go
// Go
import "github.com/platform/shared-events"

err := events.ValidateEvent(event)
```

## Best Practices

1. **Use Correlation IDs**: Always include correlation IDs for request tracing
2. **Event Versioning**: Use semantic versioning for event schemas
3. **Idempotency**: Ensure event handlers are idempotent
4. **Error Handling**: Implement proper error handling and dead letter queues
5. **Monitoring**: Monitor event processing metrics and latencies

## Topics

The library defines standard Kafka topics:

- `users` - User domain events
- `orders` - Order domain events
- `products` - Product domain events
- `payments` - Payment domain events
- `notifications` - Notification events
- `analytics` - Analytics events

## Development

### Building TypeScript

```bash
cd shared/events
npm install
npm run build
```

### Building Go

```bash
cd shared/events
go mod tidy
go build ./...
```

### Running Tests

```bash
# TypeScript
npm test

# Go
go test ./...
```

## Contributing

1. Follow the existing code style and patterns
2. Add tests for new functionality
3. Update documentation for API changes
4. Ensure backward compatibility for event schemas