import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  name: process.env.APP_NAME || 'order-service',
  version: process.env.APP_VERSION || '1.0.0',
  port: parseInt(process.env.PORT, 10) || 3001,
  host: process.env.HOST || '0.0.0.0',
  environment: process.env.NODE_ENV || 'development',
  
  // CORS Configuration
  cors: {
    origins: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
    credentials: process.env.CORS_CREDENTIALS === 'true',
  },

  // Rate Limiting
  throttle: {
    ttl: parseInt(process.env.THROTTLE_TTL, 10) || 60,
    limit: parseInt(process.env.THROTTLE_LIMIT, 10) || 100,
  },

  // Security
  jwt: {
    secret: process.env.JWT_SECRET || 'your-secret-key',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },

  // API Configuration
  api: {
    prefix: process.env.API_PREFIX || 'api',
    version: process.env.API_VERSION || 'v1',
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'json',
    file: {
      enabled: process.env.LOG_FILE_ENABLED === 'true',
      path: process.env.LOG_FILE_PATH || './logs',
      maxSize: process.env.LOG_FILE_MAX_SIZE || '10m',
      maxFiles: parseInt(process.env.LOG_FILE_MAX_FILES, 10) || 5,
    },
  },

  // Health Check
  health: {
    enabled: process.env.HEALTH_CHECK_ENABLED !== 'false',
    endpoint: process.env.HEALTH_CHECK_ENDPOINT || '/health',
  },

  // Metrics
  metrics: {
    enabled: process.env.METRICS_ENABLED !== 'false',
    endpoint: process.env.METRICS_ENDPOINT || '/metrics',
    port: parseInt(process.env.METRICS_PORT, 10) || 9090,
  },

  // Tracing
  tracing: {
    enabled: process.env.TRACING_ENABLED !== 'false',
    jaeger: {
      endpoint: process.env.JAEGER_ENDPOINT || 'http://localhost:14268/api/traces',
      serviceName: process.env.JAEGER_SERVICE_NAME || 'order-service',
      sampler: {
        type: process.env.JAEGER_SAMPLER_TYPE || 'const',
        param: parseFloat(process.env.JAEGER_SAMPLER_PARAM) || 1,
      },
    },
  },

  // External Services
  services: {
    userService: {
      url: process.env.USER_SERVICE_URL || 'http://localhost:3000',
      timeout: parseInt(process.env.USER_SERVICE_TIMEOUT, 10) || 5000,
    },
    productService: {
      url: process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002',
      timeout: parseInt(process.env.PRODUCT_SERVICE_TIMEOUT, 10) || 5000,
    },
    paymentService: {
      url: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003',
      timeout: parseInt(process.env.PAYMENT_SERVICE_TIMEOUT, 10) || 5000,
    },
    notificationService: {
      url: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3004',
      timeout: parseInt(process.env.NOTIFICATION_SERVICE_TIMEOUT, 10) || 5000,
    },
  },

  // Business Rules
  business: {
    order: {
      maxItems: parseInt(process.env.MAX_ORDER_ITEMS, 10) || 100,
      maxAmount: parseFloat(process.env.MAX_ORDER_AMOUNT) || 10000,
      cancellationWindow: parseInt(process.env.ORDER_CANCELLATION_WINDOW, 10) || 24, // hours
      processingTimeout: parseInt(process.env.ORDER_PROCESSING_TIMEOUT, 10) || 30, // minutes
    },
    saga: {
      maxRetries: parseInt(process.env.SAGA_MAX_RETRIES, 10) || 3,
      retryDelay: parseInt(process.env.SAGA_RETRY_DELAY, 10) || 5000, // milliseconds
      timeout: parseInt(process.env.SAGA_TIMEOUT, 10) || 300000, // 5 minutes
    },
  },
}));