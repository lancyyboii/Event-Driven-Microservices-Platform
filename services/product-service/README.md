# Product Service

The Product Service is a microservice responsible for managing products, categories, and inventory in the e-commerce platform. It provides RESTful APIs and GraphQL endpoints for product catalog management.

## Features

- **Product Management**: CRUD operations for products with SKU, pricing, and metadata
- **Category Management**: Hierarchical category structure with tree operations
- **Inventory Management**: Stock tracking, reservations, and low-stock alerts
- **Event-Driven Architecture**: Publishes events for product changes and inventory updates
- **Authentication & Authorization**: JWT-based auth with role-based access control
- **Rate Limiting**: Token bucket algorithm for API protection
- **Monitoring**: Prometheus metrics and Grafana dashboards
- **Distributed Tracing**: Jaeger integration for request tracing
- **Health Checks**: Comprehensive health and readiness endpoints

## Technology Stack

- **Language**: Go 1.21
- **Framework**: Gin HTTP framework
- **Database**: MongoDB
- **Message Broker**: Apache Kafka
- **Monitoring**: Prometheus + Grafana
- **Tracing**: Jaeger
- **Containerization**: Docker

## Project Structure

```
product-service/
├── cmd/
│   └── main.go                 # Application entry point
├── internal/
│   ├── config/                 # Configuration management
│   ├── models/                 # Data models
│   ├── repository/             # Data access layer
│   ├── service/                # Business logic layer
│   ├── handlers/               # HTTP handlers
│   ├── middleware/             # HTTP middleware
│   ├── router/                 # Route configuration
│   └── events/                 # Event publishing
├── monitoring/                 # Monitoring configuration
├── scripts/                    # Database initialization scripts
├── docker-compose.yml          # Local development setup
├── Dockerfile                  # Container image
└── README.md                   # This file
```

## API Endpoints

### Health Checks
- `GET /health` - Health check
- `GET /ready` - Readiness check
- `GET /live` - Liveness check

### Products
- `GET /api/v1/products` - List products (with filtering and pagination)
- `GET /api/v1/products/:id` - Get product by ID
- `GET /api/v1/products/sku/:sku` - Get product by SKU
- `POST /api/v1/admin/products` - Create product (Admin only)
- `PUT /api/v1/admin/products/:id` - Update product (Admin only)
- `DELETE /api/v1/admin/products/:id` - Delete product (Admin only)
- `GET /api/v1/products/search` - Search products
- `GET /api/v1/products/category/:categoryId` - Get products by category
- `GET /api/v1/products/low-stock` - Get low stock products

### Categories
- `GET /api/v1/categories` - List categories
- `GET /api/v1/categories/:id` - Get category by ID
- `GET /api/v1/categories/slug/:slug` - Get category by slug
- `POST /api/v1/admin/categories` - Create category (Admin only)
- `PUT /api/v1/admin/categories/:id` - Update category (Admin only)
- `DELETE /api/v1/admin/categories/:id` - Delete category (Admin only)
- `GET /api/v1/categories/root` - Get root categories
- `GET /api/v1/categories/:id/children` - Get child categories
- `GET /api/v1/categories/:id/tree` - Get category tree
- `GET /api/v1/categories/:id/path` - Get category path
- `GET /api/v1/categories/search` - Search categories

### Inventory
- `GET /api/v1/inventory` - List inventory (Inventory read access)
- `GET /api/v1/inventory/:id` - Get inventory by ID (Inventory read access)
- `GET /api/v1/inventory/product/:productId` - Get inventory by product ID (Inventory read access)
- `POST /api/v1/inventory` - Create inventory (Inventory write access)
- `PUT /api/v1/inventory/:id` - Update inventory (Inventory write access)
- `POST /api/v1/inventory/:id/adjust` - Adjust inventory quantity (Inventory write access)
- `POST /api/v1/inventory/:id/reserve` - Reserve inventory (Inventory write access)
- `POST /api/v1/inventory/:id/release` - Release inventory (Inventory write access)
- `GET /api/v1/inventory/low-stock` - Get low stock items (Inventory read access)
- `GET /api/v1/inventory/out-of-stock` - Get out of stock items (Inventory read access)
- `GET /api/v1/inventory/stats` - Get inventory statistics (Inventory read access)
- `GET /api/v1/inventory/warehouse/:warehouseId` - Get inventory by warehouse (Inventory read access)

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `SERVER_HOST` | Server host | `0.0.0.0` |
| `SERVER_PORT` | Server port | `8080` |
| `DATABASE_URI` | MongoDB connection URI | `mongodb://localhost:27017` |
| `DATABASE_NAME` | Database name | `product_service` |
| `KAFKA_BROKERS` | Kafka broker addresses | `localhost:9092` |
| `KAFKA_TOPIC` | Kafka topic for events | `product-events` |
| `JWT_SECRET` | JWT signing secret | Required |
| `TRACING_JAEGER_ENDPOINT` | Jaeger endpoint | `http://localhost:14268/api/traces` |
| `LOG_LEVEL` | Logging level | `info` |

See `.env.example` for a complete list of configuration options.

## Getting Started

### Prerequisites

- Go 1.21 or later
- Docker and Docker Compose
- MongoDB (if running locally)
- Apache Kafka (if running locally)

### Local Development with Docker Compose

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd services/product-service
   ```

2. Copy environment configuration:
   ```bash
   cp .env.example .env
   ```

3. Start all services:
   ```bash
   docker-compose up -d
   ```

4. Initialize the database:
   ```bash
   docker-compose exec mongodb mongosh product_service /docker-entrypoint-initdb.d/init-mongo.js
   ```

5. The service will be available at:
   - API: http://localhost:8080
   - Health: http://localhost:8080/health
   - Metrics: http://localhost:8080/metrics
   - Grafana: http://localhost:3000 (admin/admin)
   - Jaeger: http://localhost:16686

### Local Development (Native)

1. Install dependencies:
   ```bash
   go mod download
   ```

2. Set up environment variables:
   ```bash
   export DATABASE_URI=mongodb://localhost:27017
   export KAFKA_BROKERS=localhost:9092
   export JWT_SECRET=your-secret-key
   ```

3. Run the service:
   ```bash
   go run cmd/main.go
   ```

## Testing

Run the test suite:
```bash
go test ./...
```

Run tests with coverage:
```bash
go test -cover ./...
```

## Building

Build the binary:
```bash
go build -o bin/product-service cmd/main.go
```

Build Docker image:
```bash
docker build -t product-service .
```

## Monitoring

The service exposes Prometheus metrics at `/metrics` endpoint. Key metrics include:

- HTTP request duration and count
- Database operation metrics
- Kafka producer metrics
- Custom business metrics (inventory levels, etc.)

Grafana dashboards are provided in the `monitoring/grafana/dashboards/` directory.

## Events

The service publishes the following events to Kafka:

- `product.created` - When a product is created
- `product.updated` - When a product is updated
- `product.deleted` - When a product is deleted
- `inventory.created` - When inventory is created
- `inventory.updated` - When inventory is updated
- `inventory.adjusted` - When inventory quantity is adjusted
- `inventory.reserved` - When inventory is reserved
- `inventory.released` - When inventory is released
- `inventory.low_stock` - When inventory falls below threshold
- `inventory.out_of_stock` - When inventory reaches zero

## Security

- JWT-based authentication
- Role-based authorization (admin, inventory_read, inventory_write)
- Rate limiting with token bucket algorithm
- Input validation and sanitization
- CORS configuration

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Run the test suite
6. Submit a pull request

## License

This project is licensed under the MIT License.