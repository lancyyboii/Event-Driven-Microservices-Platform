# User Service

A comprehensive user management microservice built with Node.js, Express, TypeScript, and PostgreSQL. This service handles user authentication, authorization, profile management, and integrates with the event-driven architecture using Kafka.

## Features

- **User Management**: Complete CRUD operations for users
- **Authentication**: JWT-based authentication with refresh tokens
- **Authorization**: Role-based access control (RBAC)
- **Profile Management**: User profile creation and updates
- **Session Management**: User session tracking and management
- **Event Sourcing**: Complete audit trail with event sourcing
- **GraphQL Federation**: Apollo Federation subgraph for schema composition
- **REST API**: RESTful endpoints for all operations
- **Security**: Comprehensive security measures including rate limiting, validation, and encryption
- **Monitoring**: Health checks, metrics, and distributed tracing

## Technology Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: PostgreSQL with Prisma ORM
- **Authentication**: JWT with bcryptjs
- **GraphQL**: Apollo Server with Federation
- **Event Streaming**: Kafka with Avro serialization
- **Tracing**: Jaeger with OpenTracing
- **Logging**: Winston
- **Validation**: express-validator
- **Testing**: Jest with Supertest

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password` - Confirm password reset
- `POST /api/auth/change-password` - Change password
- `POST /api/auth/verify-email` - Request email verification
- `POST /api/auth/confirm-email` - Confirm email verification
- `GET /api/auth/me` - Get current user profile

### User Management
- `GET /api/users` - Get all users (admin only)
- `GET /api/users/:id` - Get user by ID
- `PUT /api/users/:id` - Update user
- `PUT /api/users/:id/profile` - Update user profile
- `POST /api/users/:id/activate` - Activate user (admin only)
- `POST /api/users/:id/deactivate` - Deactivate user (admin only)
- `DELETE /api/users/:id` - Delete user (admin only)
- `GET /api/users/:id/sessions` - Get user sessions
- `DELETE /api/users/:id/sessions/:sessionId` - Terminate session
- `DELETE /api/users/:id/sessions` - Terminate all sessions
- `GET /api/users/:id/audit-logs` - Get user audit logs (admin only)

### Health & Monitoring
- `GET /health` - Basic health check
- `GET /health/detailed` - Detailed health check
- `GET /health/ready` - Readiness probe
- `GET /health/live` - Liveness probe
- `GET /metrics` - Prometheus metrics

## GraphQL Schema

The service exposes a GraphQL subgraph that can be federated with other services:

```graphql
type User @key(fields: "id") {
  id: ID!
  email: String!
  username: String!
  fullName: String
  role: UserRole!
  isActive: Boolean!
  isEmailVerified: Boolean!
  profile: UserProfile
  createdAt: DateTime!
  updatedAt: DateTime!
}

type UserProfile {
  firstName: String
  lastName: String
  avatar: String
  bio: String
  phone: String
  dateOfBirth: DateTime
  address: String
  city: String
  country: String
  timezone: String
}

enum UserRole {
  USER
  ADMIN
  MODERATOR
}
```

## Environment Variables

Copy `.env.example` to `.env` and configure the following variables:

```bash
# Server Configuration
PORT=3001
NODE_ENV=development

# Database
DATABASE_URL="postgresql://username:password@localhost:5432/user_service_db"

# JWT
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Kafka
KAFKA_BROKERS=localhost:9092
SCHEMA_REGISTRY_URL=http://localhost:8081

# Tracing
JAEGER_ENDPOINT=http://localhost:14268/api/traces
```

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Kafka 2.8+
- Schema Registry

### Installation

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. Set up the database:
```bash
npm run prisma:migrate
npm run prisma:generate
```

4. Start the development server:
```bash
npm run dev
```

### Docker

Build and run with Docker:

```bash
# Build the image
npm run docker:build

# Run the container
npm run docker:run
```

## Development

### Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run test` - Run tests
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage
- `npm run lint` - Lint code
- `npm run lint:fix` - Fix linting issues
- `npm run prisma:generate` - Generate Prisma client
- `npm run prisma:migrate` - Run database migrations
- `npm run prisma:studio` - Open Prisma Studio

### Database Schema

The service uses Prisma ORM with the following main models:

- **User**: Core user information and authentication
- **UserProfile**: Extended user profile information
- **UserSession**: Active user sessions
- **UserAuditLog**: Audit trail for user actions
- **UserEvent**: Event sourcing for user-related events

### Event Publishing

The service publishes the following events:

- `USER_CREATED` - When a new user is registered
- `USER_UPDATED` - When user information is updated
- `USER_DELETED` - When a user is deleted
- `USER_ACTIVATED` - When a user account is activated
- `USER_DEACTIVATED` - When a user account is deactivated
- `USER_PROFILE_UPDATED` - When user profile is updated
- `USER_PASSWORD_CHANGED` - When user password is changed
- `USER_EMAIL_VERIFIED` - When user email is verified

## Security Features

- **Password Hashing**: bcryptjs with configurable rounds
- **JWT Tokens**: Secure token-based authentication
- **Rate Limiting**: Configurable rate limiting per endpoint
- **Input Validation**: Comprehensive request validation
- **CORS**: Configurable CORS policies
- **Helmet**: Security headers
- **Role-based Access**: Fine-grained authorization
- **Session Management**: Secure session handling

## Monitoring & Observability

- **Health Checks**: Multiple health check endpoints
- **Metrics**: Prometheus-compatible metrics
- **Distributed Tracing**: Jaeger integration
- **Structured Logging**: Winston with correlation IDs
- **Error Tracking**: Comprehensive error handling and logging

## Testing

Run the test suite:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

## Contributing

1. Follow the existing code style and patterns
2. Add tests for new features
3. Update documentation as needed
4. Ensure all tests pass before submitting

## License

MIT License - see LICENSE file for details