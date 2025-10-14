# Build stage
FROM golang:1.24-alpine AS builder

# Install build dependencies
RUN apk add --no-cache git ca-certificates tzdata

# Set Go proxy and other environment variables
ENV GOPROXY=https://proxy.golang.org,direct
ENV GOSUMDB=sum.golang.org
ENV GOPRIVATE=""

# Set working directory
WORKDIR /app

# Copy shared events module
COPY shared/events /shared/events

# Copy go mod files
COPY services/payment-service/go.mod ./
# Copy go.sum if it exists (optional)
COPY services/payment-service/go.su[m] ./

# Copy source code first
COPY services/payment-service .

# Download dependencies and tidy
RUN go mod tidy && go mod download

# Build the application
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o main ./cmd/server

# Runtime stage
FROM alpine:3.18

# Install runtime dependencies
RUN apk --no-cache add ca-certificates tzdata

# Create non-root user
RUN addgroup -g 1001 -S payment && \
    adduser -u 1001 -S payment -G payment

# Set working directory
WORKDIR /app

# Copy binary from builder stage
COPY --from=builder /app/main .

# Copy timezone data
COPY --from=builder /usr/share/zoneinfo /usr/share/zoneinfo

# Change ownership to non-root user
RUN chown -R payment:payment /app

# Switch to non-root user
USER payment

# Expose port
EXPOSE 8003

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8003/health || exit 1

# Set environment variables
ENV GIN_MODE=release
ENV PORT=8003

# Run the application
CMD ["./main"]