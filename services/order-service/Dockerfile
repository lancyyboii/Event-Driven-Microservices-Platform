# Multi-stage build for Order Service
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Copy shared events
COPY shared/events/dist/ ../shared/events/
COPY shared/events/package.json ../shared/events/

# Copy package files
COPY services/order-service/package*.json ./
COPY services/order-service/tsconfig*.json ./

# Install all dependencies (including dev dependencies for build)
RUN npm install && npm cache clean --force

# Copy source code
COPY services/order-service/src/ ./src/

# Production stage
FROM node:18-alpine AS production

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create app user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nestjs -u 1001

# Set working directory
WORKDIR /app

# Copy source files and dependencies
COPY --from=builder --chown=nestjs:nodejs /app/src ./src
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package*.json ./
COPY --from=builder --chown=nestjs:nodejs /app/tsconfig*.json ./
COPY --from=builder --chown=nestjs:nodejs /app/../shared ../shared

# Copy any additional files needed at runtime
COPY --chown=nestjs:nodejs services/order-service/.env.example .env

# Create logs directory
RUN mkdir -p logs && chown nestjs:nodejs logs

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["npx", "ts-node", "src/main.ts"]