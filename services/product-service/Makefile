# Product Service Makefile

.PHONY: help build run test clean docker-build docker-run docker-stop deps lint fmt vet

# Variables
BINARY_NAME=product-service
DOCKER_IMAGE=product-service:latest
DOCKER_COMPOSE_FILE=docker-compose.yml

# Default target
help: ## Show this help message
	@echo 'Usage: make [target]'
	@echo ''
	@echo 'Targets:'
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z_-]+:.*?## / {printf "  %-15s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# Development
deps: ## Download dependencies
	go mod download
	go mod tidy

build: ## Build the binary
	go build -o bin/$(BINARY_NAME) cmd/main.go

run: ## Run the service locally
	go run cmd/main.go

test: ## Run tests
	go test -v ./...

test-coverage: ## Run tests with coverage
	go test -v -cover ./...

test-coverage-html: ## Run tests with coverage and generate HTML report
	go test -v -coverprofile=coverage.out ./...
	go tool cover -html=coverage.out -o coverage.html

# Code quality
lint: ## Run golangci-lint
	golangci-lint run

fmt: ## Format code
	go fmt ./...

vet: ## Run go vet
	go vet ./...

# Docker
docker-build: ## Build Docker image
	docker build -t $(DOCKER_IMAGE) .

docker-run: ## Run service in Docker
	docker run -p 8080:8080 --env-file .env $(DOCKER_IMAGE)

# Docker Compose
up: ## Start all services with docker-compose
	docker-compose -f $(DOCKER_COMPOSE_FILE) up -d

down: ## Stop all services
	docker-compose -f $(DOCKER_COMPOSE_FILE) down

logs: ## Show logs from all services
	docker-compose -f $(DOCKER_COMPOSE_FILE) logs -f

logs-service: ## Show logs from product-service only
	docker-compose -f $(DOCKER_COMPOSE_FILE) logs -f product-service

restart: ## Restart the product-service
	docker-compose -f $(DOCKER_COMPOSE_FILE) restart product-service

# Database
db-init: ## Initialize database with sample data
	docker-compose -f $(DOCKER_COMPOSE_FILE) exec mongodb mongosh product_service /docker-entrypoint-initdb.d/init-mongo.js

db-shell: ## Connect to MongoDB shell
	docker-compose -f $(DOCKER_COMPOSE_FILE) exec mongodb mongosh product_service

# Monitoring
grafana: ## Open Grafana dashboard
	@echo "Opening Grafana at http://localhost:3000"
	@echo "Default credentials: admin/admin"

jaeger: ## Open Jaeger UI
	@echo "Opening Jaeger at http://localhost:16686"

prometheus: ## Open Prometheus UI
	@echo "Opening Prometheus at http://localhost:9090"

# Cleanup
clean: ## Clean build artifacts
	rm -rf bin/
	rm -f coverage.out coverage.html
	docker system prune -f

clean-all: ## Clean everything including Docker volumes
	docker-compose -f $(DOCKER_COMPOSE_FILE) down -v
	docker system prune -af
	rm -rf bin/
	rm -f coverage.out coverage.html

# Health checks
health: ## Check service health
	curl -f http://localhost:8080/health || exit 1

ready: ## Check service readiness
	curl -f http://localhost:8080/ready || exit 1

# API testing
test-api: ## Run basic API tests
	@echo "Testing health endpoint..."
	curl -f http://localhost:8080/health
	@echo "\nTesting products endpoint..."
	curl -f http://localhost:8080/api/v1/products
	@echo "\nTesting categories endpoint..."
	curl -f http://localhost:8080/api/v1/categories

# Development workflow
dev: deps fmt vet test build ## Run full development workflow

# Production build
prod-build: ## Build for production
	CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o bin/$(BINARY_NAME) cmd/main.go

# Install tools
install-tools: ## Install development tools
	go install github.com/golangci/golangci-lint/cmd/golangci-lint@latest