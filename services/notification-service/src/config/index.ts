import Joi from 'joi';

// Configuration schema for validation
const configSchema = Joi.object({
  server: Joi.object({
    port: Joi.number().port().default(8004),
    nodeEnv: Joi.string().valid('development', 'production', 'test').default('development'),
    apiVersion: Joi.string().default('v1')
  }).required(),

  redis: Joi.object({
    host: Joi.string().default('localhost'),
    port: Joi.number().port().default(6379),
    password: Joi.string().allow('').optional(),
    db: Joi.number().min(0).default(0),
    keyPrefix: Joi.string().default('notification:'),
    connectTimeout: Joi.number().positive().default(10000),
    commandTimeout: Joi.number().positive().default(5000),
    retryDelayOnFailure: Joi.number().positive().default(100),
    maxRetryDelay: Joi.number().positive().default(2000)
  }).required(),

  kafka: Joi.object({
    brokers: Joi.array().items(Joi.string()).default(['localhost:9092']),
    clientId: Joi.string().default('notification-service'),
    groupId: Joi.string().default('notification-service-group'),
    topics: Joi.array().items(Joi.string()).default(['notifications', 'user-events', 'payment-events']),
    connectTimeout: Joi.number().positive().default(10000),
    requestTimeout: Joi.number().positive().default(30000),
    sessionTimeout: Joi.number().positive().default(30000),
    rebalanceTimeout: Joi.number().positive().default(60000),
    heartbeatInterval: Joi.number().positive().default(3000)
  }).required(),

  email: Joi.object({
    enabled: Joi.boolean().default(true),
    provider: Joi.string().valid('smtp', 'sendgrid').default('smtp'),
    smtp: Joi.object({
      host: Joi.string().default('smtp.gmail.com'),
      port: Joi.number().port().default(587),
      secure: Joi.boolean().default(false),
      user: Joi.string().email().required(),
      password: Joi.string().required()
    }).when('provider', { is: 'smtp', then: Joi.required() }),
    sendgrid: Joi.object({
      apiKey: Joi.string().required(),
      fromEmail: Joi.string().email().required(),
      fromName: Joi.string().required()
    }).when('provider', { is: 'sendgrid', then: Joi.required() }),
    fromName: Joi.string().default('Event Platform'),
    fromAddress: Joi.string().email().default('noreply@eventplatform.com'),
    replyTo: Joi.string().email().default('support@eventplatform.com')
  }).required(),

  sms: Joi.object({
    enabled: Joi.boolean().default(true),
    twilio: Joi.object({
      accountSid: Joi.string().required(),
      authToken: Joi.string().required(),
      phoneNumber: Joi.string().required()
    }).required(),
    fromName: Joi.string().default('EventPlatform')
  }).required(),

  push: Joi.object({
    enabled: Joi.boolean().default(false),
    fcm: Joi.object({
      serverKey: Joi.string().optional(),
      projectId: Joi.string().optional()
    }).optional(),
    apns: Joi.object({
      keyId: Joi.string().optional(),
      teamId: Joi.string().optional(),
      bundleId: Joi.string().optional()
    }).optional()
  }).required(),

  template: Joi.object({
    engine: Joi.string().valid('handlebars').default('handlebars'),
    cacheEnabled: Joi.boolean().default(true),
    cacheTtl: Joi.number().positive().default(3600),
    defaultLanguage: Joi.string().default('en'),
    supportedLanguages: Joi.array().items(Joi.string()).default(['en', 'es', 'fr', 'de'])
  }).required(),

  queue: Joi.object({
    enabled: Joi.boolean().default(true),
    redis: Joi.object({
      host: Joi.string().default('localhost'),
      port: Joi.number().port().default(6379),
      password: Joi.string().allow('').optional(),
      db: Joi.number().min(0).default(1)
    }).required(),
    concurrency: Joi.object({
      email: Joi.number().positive().default(5),
      sms: Joi.number().positive().default(3),
      push: Joi.number().positive().default(10)
    }).required(),
    retryAttempts: Joi.number().min(0).default(3),
    retryDelay: Joi.number().positive().default(5000)
  }).required(),

  rateLimit: Joi.object({
    enabled: Joi.boolean().default(true),
    windowMs: Joi.number().positive().default(900000), // 15 minutes
    maxRequests: Joi.number().positive().default(100),
    skipSuccessfulRequests: Joi.boolean().default(false),
    skipFailedRequests: Joi.boolean().default(false)
  }).required(),

  security: Joi.object({
    jwtSecret: Joi.string().min(32).required(),
    jwtExpiresIn: Joi.string().default('24h'),
    corsOrigin: Joi.alternatives().try(
      Joi.string(),
      Joi.array().items(Joi.string())
    ).default(['http://localhost:3000', 'http://localhost:4000']),
    corsCredentials: Joi.boolean().default(true)
  }).required(),

  logging: Joi.object({
    level: Joi.string().valid('error', 'warn', 'info', 'debug').default('info'),
    format: Joi.string().valid('json', 'simple').default('json'),
    file: Joi.object({
      enabled: Joi.boolean().default(true),
      path: Joi.string().default('logs/notification-service.log'),
      maxSize: Joi.string().default('10m'),
      maxFiles: Joi.number().positive().default(5),
      datePattern: Joi.string().default('YYYY-MM-DD')
    }).required()
  }).required(),

  monitoring: Joi.object({
    metricsEnabled: Joi.boolean().default(true),
    metricsPath: Joi.string().default('/metrics'),
    healthCheckEnabled: Joi.boolean().default(true),
    healthCheckPath: Joi.string().default('/health')
  }).required(),

  notification: Joi.object({
    defaults: Joi.object({
      emailEnabled: Joi.boolean().default(true),
      smsEnabled: Joi.boolean().default(false),
      pushEnabled: Joi.boolean().default(false)
    }).required(),
    retentionDays: Joi.number().positive().default(30),
    maxNotificationSize: Joi.number().positive().default(1048576), // 1MB
    maxAttachmentSize: Joi.number().positive().default(10485760), // 10MB
    allowedAttachmentTypes: Joi.array().items(Joi.string()).default([
      'pdf', 'doc', 'docx', 'txt', 'jpg', 'jpeg', 'png', 'gif'
    ])
  }).required(),

  retry: Joi.object({
    maxAttempts: Joi.number().positive().default(3),
    backoffFactor: Joi.number().positive().default(2),
    initialDelay: Joi.number().positive().default(1000),
    maxDelay: Joi.number().positive().default(30000)
  }).required(),

  circuitBreaker: Joi.object({
    enabled: Joi.boolean().default(true),
    failureThreshold: Joi.number().positive().default(5),
    resetTimeout: Joi.number().positive().default(60000),
    monitorTimeout: Joi.number().positive().default(10000)
  }).required(),

  webhook: Joi.object({
    enabled: Joi.boolean().default(true),
    secret: Joi.string().min(16).required(),
    timeout: Joi.number().positive().default(10000),
    retryAttempts: Joi.number().min(0).default(3)
  }).required(),

  development: Joi.object({
    simulateEmail: Joi.boolean().default(false),
    simulateSms: Joi.boolean().default(false),
    simulatePush: Joi.boolean().default(false),
    testEmailRecipient: Joi.string().email().optional(),
    testSmsRecipient: Joi.string().optional()
  }).required(),

  performance: Joi.object({
    maxConcurrentNotifications: Joi.number().positive().default(50),
    notificationBatchSize: Joi.number().positive().default(100),
    cacheTtl: Joi.number().positive().default(3600),
    connectionPoolSize: Joi.number().positive().default(10)
  }).required()
});

// Load and validate configuration
function loadConfig() {
  const rawConfig = {
    server: {
      port: parseInt(process.env.PORT || '8004', 10),
      nodeEnv: process.env.NODE_ENV || 'development',
      apiVersion: process.env.API_VERSION || 'v1'
    },
    redis: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      password: process.env.REDIS_PASSWORD || '',
      db: parseInt(process.env.REDIS_DB || '0', 10),
      keyPrefix: process.env.REDIS_KEY_PREFIX || 'notification:',
      connectTimeout: parseInt(process.env.REDIS_CONNECT_TIMEOUT || '10000', 10),
      commandTimeout: parseInt(process.env.REDIS_COMMAND_TIMEOUT || '5000', 10),
      retryDelayOnFailure: parseInt(process.env.REDIS_RETRY_DELAY_ON_FAILURE || '100', 10),
      maxRetryDelay: parseInt(process.env.REDIS_MAX_RETRY_DELAY || '2000', 10)
    },
    nats: {
      url: process.env.NATS_URL || 'nats://localhost:4222',
      clusterId: process.env.NATS_CLUSTER_ID || 'notification-cluster',
      clientId: process.env.NATS_CLIENT_ID || 'notification-service',
      connectTimeout: parseInt(process.env.NATS_CONNECT_TIMEOUT || '10000', 10),
      reconnectTimeWait: parseInt(process.env.NATS_RECONNECT_TIME_WAIT || '2000', 10),
      maxReconnectAttempts: parseInt(process.env.NATS_MAX_RECONNECT_ATTEMPTS || '10', 10)
    },
    email: {
      enabled: process.env.EMAIL_ENABLED === 'true',
      provider: process.env.EMAIL_PROVIDER || 'smtp',
      smtp: {
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        user: process.env.SMTP_USER || '',
        password: process.env.SMTP_PASSWORD || ''
      },
      sendgrid: {
        apiKey: process.env.SENDGRID_API_KEY || '',
        fromEmail: process.env.SENDGRID_FROM_EMAIL || '',
        fromName: process.env.SENDGRID_FROM_NAME || ''
      },
      fromName: process.env.EMAIL_FROM_NAME || 'Event Platform',
      fromAddress: process.env.EMAIL_FROM_ADDRESS || 'noreply@eventplatform.com',
      replyTo: process.env.EMAIL_REPLY_TO || 'support@eventplatform.com'
    },
    sms: {
      enabled: process.env.SMS_ENABLED === 'true',
      twilio: {
        accountSid: process.env.TWILIO_ACCOUNT_SID || '',
        authToken: process.env.TWILIO_AUTH_TOKEN || '',
        phoneNumber: process.env.TWILIO_PHONE_NUMBER || ''
      },
      fromName: process.env.SMS_FROM_NAME || 'EventPlatform'
    },
    push: {
      enabled: process.env.PUSH_ENABLED === 'true',
      fcm: {
        serverKey: process.env.FCM_SERVER_KEY,
        projectId: process.env.FCM_PROJECT_ID
      },
      apns: {
        keyId: process.env.APNS_KEY_ID,
        teamId: process.env.APNS_TEAM_ID,
        bundleId: process.env.APNS_BUNDLE_ID
      }
    },
    template: {
      engine: process.env.TEMPLATE_ENGINE || 'handlebars',
      cacheEnabled: process.env.TEMPLATE_CACHE_ENABLED !== 'false',
      cacheTtl: parseInt(process.env.TEMPLATE_CACHE_TTL || '3600', 10),
      defaultLanguage: process.env.DEFAULT_LANGUAGE || 'en',
      supportedLanguages: (process.env.SUPPORTED_LANGUAGES || 'en,es,fr,de').split(',')
    },
    queue: {
      enabled: process.env.QUEUE_ENABLED !== 'false',
      redis: {
        host: process.env.QUEUE_REDIS_HOST || 'localhost',
        port: parseInt(process.env.QUEUE_REDIS_PORT || '6379', 10),
        password: process.env.QUEUE_REDIS_PASSWORD || '',
        db: parseInt(process.env.QUEUE_REDIS_DB || '1', 10)
      },
      concurrency: {
        email: parseInt(process.env.EMAIL_QUEUE_CONCURRENCY || '5', 10),
        sms: parseInt(process.env.SMS_QUEUE_CONCURRENCY || '3', 10),
        push: parseInt(process.env.PUSH_QUEUE_CONCURRENCY || '10', 10)
      },
      retryAttempts: parseInt(process.env.QUEUE_RETRY_ATTEMPTS || '3', 10),
      retryDelay: parseInt(process.env.QUEUE_RETRY_DELAY || '5000', 10)
    },
    rateLimit: {
      enabled: process.env.RATE_LIMIT_ENABLED !== 'false',
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
      maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
      skipSuccessfulRequests: process.env.RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS === 'true',
      skipFailedRequests: process.env.RATE_LIMIT_SKIP_FAILED_REQUESTS === 'true'
    },
    security: {
      jwtSecret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-for-notification-service',
      jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
      corsOrigin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : ['http://localhost:3000', 'http://localhost:4000'],
      corsCredentials: process.env.CORS_CREDENTIALS !== 'false'
    },
    logging: {
      level: process.env.LOG_LEVEL || 'info',
      format: process.env.LOG_FORMAT || 'json',
      file: {
        enabled: process.env.LOG_FILE_ENABLED !== 'false',
        path: process.env.LOG_FILE_PATH || 'logs/notification-service.log',
        maxSize: process.env.LOG_FILE_MAX_SIZE || '10m',
        maxFiles: parseInt(process.env.LOG_FILE_MAX_FILES || '5', 10),
        datePattern: process.env.LOG_FILE_DATE_PATTERN || 'YYYY-MM-DD'
      }
    },
    monitoring: {
      metricsEnabled: process.env.METRICS_ENABLED !== 'false',
      metricsPath: process.env.METRICS_PATH || '/metrics',
      healthCheckEnabled: process.env.HEALTH_CHECK_ENABLED !== 'false',
      healthCheckPath: process.env.HEALTH_CHECK_PATH || '/health'
    },
    notification: {
      defaults: {
        emailEnabled: process.env.DEFAULT_EMAIL_ENABLED !== 'false',
        smsEnabled: process.env.DEFAULT_SMS_ENABLED === 'true',
        pushEnabled: process.env.DEFAULT_PUSH_ENABLED === 'true'
      },
      retentionDays: parseInt(process.env.NOTIFICATION_RETENTION_DAYS || '30', 10),
      maxNotificationSize: parseInt(process.env.MAX_NOTIFICATION_SIZE || '1048576', 10),
      maxAttachmentSize: parseInt(process.env.ATTACHMENT_MAX_SIZE || '10485760', 10),
      allowedAttachmentTypes: (process.env.ATTACHMENT_ALLOWED_TYPES || 'pdf,doc,docx,txt,jpg,jpeg,png,gif').split(',')
    },
    retry: {
      maxAttempts: parseInt(process.env.MAX_RETRY_ATTEMPTS || '3', 10),
      backoffFactor: parseFloat(process.env.RETRY_BACKOFF_FACTOR || '2'),
      initialDelay: parseInt(process.env.RETRY_INITIAL_DELAY || '1000', 10),
      maxDelay: parseInt(process.env.RETRY_MAX_DELAY || '30000', 10)
    },
    circuitBreaker: {
      enabled: process.env.CIRCUIT_BREAKER_ENABLED !== 'false',
      failureThreshold: parseInt(process.env.CIRCUIT_BREAKER_FAILURE_THRESHOLD || '5', 10),
      resetTimeout: parseInt(process.env.CIRCUIT_BREAKER_RESET_TIMEOUT || '60000', 10),
      monitorTimeout: parseInt(process.env.CIRCUIT_BREAKER_MONITOR_TIMEOUT || '10000', 10)
    },
    webhook: {
      enabled: process.env.WEBHOOK_ENABLED !== 'false',
      secret: process.env.WEBHOOK_SECRET || 'your-webhook-secret-key',
      timeout: parseInt(process.env.WEBHOOK_TIMEOUT || '10000', 10),
      retryAttempts: parseInt(process.env.WEBHOOK_RETRY_ATTEMPTS || '3', 10)
    },
    development: {
      simulateEmail: process.env.SIMULATE_EMAIL === 'true',
      simulateSms: process.env.SIMULATE_SMS === 'true',
      simulatePush: process.env.SIMULATE_PUSH === 'true',
      testEmailRecipient: process.env.TEST_EMAIL_RECIPIENT,
      testSmsRecipient: process.env.TEST_SMS_RECIPIENT
    },
    performance: {
      maxConcurrentNotifications: parseInt(process.env.MAX_CONCURRENT_NOTIFICATIONS || '50', 10),
      notificationBatchSize: parseInt(process.env.NOTIFICATION_BATCH_SIZE || '100', 10),
      cacheTtl: parseInt(process.env.CACHE_TTL || '3600', 10),
      connectionPoolSize: parseInt(process.env.CONNECTION_POOL_SIZE || '10', 10)
    }
  };

  // Validate configuration
  const { error, value } = configSchema.validate(rawConfig, {
    allowUnknown: false,
    abortEarly: false
  });

  if (error) {
    throw new Error(`Configuration validation failed: ${error.message}`);
  }

  return value;
}

export const config = loadConfig();
export type Config = typeof config;