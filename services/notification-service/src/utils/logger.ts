import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { config } from '@/config';

// Custom log levels
const customLevels = {
  levels: {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    debug: 4
  },
  colors: {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'magenta',
    debug: 'blue'
  }
};

// Add colors to winston
winston.addColors(customLevels.colors);

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize({ all: true }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let log = `${timestamp} [${level}]: ${message}`;
    
    // Add metadata if present
    if (Object.keys(meta).length > 0) {
      log += ` ${JSON.stringify(meta, null, 2)}`;
    }
    
    return log;
  })
);

// Custom format for file output
const fileFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create transports array
const transports: winston.transport[] = [];

// Console transport for development
if (config.server.nodeEnv === 'development') {
  transports.push(
    new winston.transports.Console({
      level: config.logging.level,
      format: consoleFormat
    })
  );
}

// File transport if enabled
if (config.logging.file.enabled) {
  // Error log file
  transports.push(
    new DailyRotateFile({
      filename: config.logging.file.path.replace('.log', '-error.log'),
      datePattern: config.logging.file.datePattern,
      level: 'error',
      format: fileFormat,
      maxSize: config.logging.file.maxSize,
      maxFiles: config.logging.file.maxFiles,
      zippedArchive: true
    })
  );

  // Combined log file
  transports.push(
    new DailyRotateFile({
      filename: config.logging.file.path,
      datePattern: config.logging.file.datePattern,
      format: fileFormat,
      maxSize: config.logging.file.maxSize,
      maxFiles: config.logging.file.maxFiles,
      zippedArchive: true
    })
  );
}

// Create logger instance
const logger = winston.createLogger({
  levels: customLevels.levels,
  level: config.logging.level,
  format: fileFormat,
  transports,
  exitOnError: false
});

// Create child logger with context
export function createLogger(context: string) {
  return logger.child({ context });
}

// Notification-specific logging functions
export const notificationLogger = {
  created: (notificationId: string, type: string, userId: string) => {
    logger.info('Notification created', {
      notificationId,
      type,
      userId,
      action: 'notification.created'
    });
  },

  sent: (notificationId: string, type: string, userId: string, channel: string, messageId?: string) => {
    logger.info('Notification sent', {
      notificationId,
      type,
      userId,
      channel,
      messageId,
      action: 'notification.sent'
    });
  },

  delivered: (notificationId: string, type: string, userId: string, deliveryTime: number) => {
    logger.info('Notification delivered', {
      notificationId,
      type,
      userId,
      deliveryTime,
      action: 'notification.delivered'
    });
  },

  failed: (notificationId: string, type: string, userId: string, error: string, attempt: number) => {
    logger.error('Notification failed', {
      notificationId,
      type,
      userId,
      error,
      attempt,
      action: 'notification.failed'
    });
  },

  retried: (notificationId: string, type: string, attempt: number, nextRetry?: Date) => {
    logger.warn('Notification retry scheduled', {
      notificationId,
      type,
      attempt,
      nextRetry,
      action: 'notification.retried'
    });
  },

  cancelled: (notificationId: string, type: string, reason: string) => {
    logger.info('Notification cancelled', {
      notificationId,
      type,
      reason,
      action: 'notification.cancelled'
    });
  },

  opened: (notificationId: string, type: string, userId: string) => {
    logger.info('Notification opened', {
      notificationId,
      type,
      userId,
      action: 'notification.opened'
    });
  },

  clicked: (notificationId: string, type: string, userId: string, link?: string) => {
    logger.info('Notification clicked', {
      notificationId,
      type,
      userId,
      link,
      action: 'notification.clicked'
    });
  }
};

// Template-specific logging functions
export const templateLogger = {
  created: (templateId: string, name: string, type: string[]) => {
    logger.info('Template created', {
      templateId,
      name,
      type,
      action: 'template.created'
    });
  },

  updated: (templateId: string, name: string, changes: string[]) => {
    logger.info('Template updated', {
      templateId,
      name,
      changes,
      action: 'template.updated'
    });
  },

  published: (templateId: string, name: string) => {
    logger.info('Template published', {
      templateId,
      name,
      action: 'template.published'
    });
  },

  used: (templateId: string, name: string, notificationId: string) => {
    logger.info('Template used', {
      templateId,
      name,
      notificationId,
      action: 'template.used'
    });
  },

  renderError: (templateId: string, name: string, error: string, data: any) => {
    logger.error('Template render error', {
      templateId,
      name,
      error,
      data,
      action: 'template.render.error'
    });
  }
};

// User preferences logging functions
export const userLogger = {
  preferencesCreated: (userId: string, language: string, timezone: string) => {
    logger.info('User preferences created', {
      userId,
      language,
      timezone,
      action: 'user.preferences.created'
    });
  },

  preferencesUpdated: (userId: string, changes: string[]) => {
    logger.info('User preferences updated', {
      userId,
      changes,
      action: 'user.preferences.updated'
    });
  },

  contactVerified: (userId: string, type: 'email' | 'phone', contact: string) => {
    logger.info('User contact verified', {
      userId,
      type,
      contact: type === 'email' ? contact : contact.replace(/\d(?=\d{4})/g, '*'),
      action: 'user.contact.verified'
    });
  },

  deviceAdded: (userId: string, deviceType: string, platform: string) => {
    logger.info('User device added', {
      userId,
      deviceType,
      platform,
      action: 'user.device.added'
    });
  },

  unsubscribed: (userId: string, type: string, token: string) => {
    logger.info('User unsubscribed', {
      userId,
      type,
      token: token.substring(0, 8) + '...',
      action: 'user.unsubscribed'
    });
  }
};

// Service-specific logging functions
export const serviceLogger = {
  started: (serviceName: string, port?: number) => {
    logger.info('Service started', {
      serviceName,
      port,
      nodeEnv: config.server.nodeEnv,
      action: 'service.started'
    });
  },

  stopped: (serviceName: string, reason?: string) => {
    logger.info('Service stopped', {
      serviceName,
      reason,
      action: 'service.stopped'
    });
  },

  connected: (serviceName: string, connectionString?: string) => {
    logger.info('Service connected', {
      serviceName,
      connectionString: connectionString?.replace(/\/\/.*@/, '//***@'),
      action: 'service.connected'
    });
  },

  disconnected: (serviceName: string, error?: string) => {
    logger.warn('Service disconnected', {
      serviceName,
      error,
      action: 'service.disconnected'
    });
  },

  error: (serviceName: string, error: string, details?: any) => {
    logger.error('Service error', {
      serviceName,
      error,
      details,
      action: 'service.error'
    });
  },

  healthCheck: (serviceName: string, status: 'healthy' | 'unhealthy', details?: any) => {
    const logLevel = status === 'healthy' ? 'info' : 'error';
    logger.log(logLevel, 'Service health check', {
      serviceName,
      status,
      details,
      action: 'service.health.check'
    });
  }
};

// Queue-specific logging functions
export const queueLogger = {
  jobAdded: (queueName: string, jobId: string, jobType: string, priority: number) => {
    logger.info('Queue job added', {
      queueName,
      jobId,
      jobType,
      priority,
      action: 'queue.job.added'
    });
  },

  jobStarted: (queueName: string, jobId: string, jobType: string, attempt: number) => {
    logger.info('Queue job started', {
      queueName,
      jobId,
      jobType,
      attempt,
      action: 'queue.job.started'
    });
  },

  jobCompleted: (queueName: string, jobId: string, jobType: string, duration: number) => {
    logger.info('Queue job completed', {
      queueName,
      jobId,
      jobType,
      duration,
      action: 'queue.job.completed'
    });
  },

  jobFailed: (queueName: string, jobId: string, jobType: string, error: string, attempt: number) => {
    logger.error('Queue job failed', {
      queueName,
      jobId,
      jobType,
      error,
      attempt,
      action: 'queue.job.failed'
    });
  },

  jobRetried: (queueName: string, jobId: string, jobType: string, attempt: number, delay: number) => {
    logger.warn('Queue job retried', {
      queueName,
      jobId,
      jobType,
      attempt,
      delay,
      action: 'queue.job.retried'
    });
  },

  jobStalled: (queueName: string, jobId: string, jobType: string) => {
    logger.warn('Queue job stalled', {
      queueName,
      jobId,
      jobType,
      action: 'queue.job.stalled'
    });
  }
};

// API-specific logging functions
export const apiLogger = {
  request: (method: string, url: string, userId?: string, requestId?: string, ip?: string) => {
    logger.http('API request', {
      method,
      url,
      userId,
      requestId,
      ip,
      action: 'api.request'
    });
  },

  response: (method: string, url: string, statusCode: number, duration: number, requestId?: string) => {
    const logLevel = statusCode >= 400 ? 'warn' : 'http';
    logger.log(logLevel, 'API response', {
      method,
      url,
      statusCode,
      duration,
      requestId,
      action: 'api.response'
    });
  },

  error: (method: string, url: string, error: string, statusCode: number, requestId?: string) => {
    logger.error('API error', {
      method,
      url,
      error,
      statusCode,
      requestId,
      action: 'api.error'
    });
  },

  rateLimited: (ip: string, endpoint: string, limit: number) => {
    logger.warn('Rate limit exceeded', {
      ip,
      endpoint,
      limit,
      action: 'api.rate.limited'
    });
  },

  unauthorized: (method: string, url: string, reason: string, ip?: string) => {
    logger.warn('Unauthorized access attempt', {
      method,
      url,
      reason,
      ip,
      action: 'api.unauthorized'
    });
  }
};

// Security-specific logging functions
export const securityLogger = {
  authSuccess: (userId: string, method: string, ip?: string) => {
    logger.info('Authentication successful', {
      userId,
      method,
      ip,
      action: 'security.auth.success'
    });
  },

  authFailure: (identifier: string, method: string, reason: string, ip?: string) => {
    logger.warn('Authentication failed', {
      identifier,
      method,
      reason,
      ip,
      action: 'security.auth.failure'
    });
  },

  suspiciousActivity: (userId: string, activity: string, details: any, ip?: string) => {
    logger.warn('Suspicious activity detected', {
      userId,
      activity,
      details,
      ip,
      action: 'security.suspicious.activity'
    });
  },

  webhookVerificationFailed: (url: string, signature: string, ip?: string) => {
    logger.warn('Webhook signature verification failed', {
      url,
      signature: signature.substring(0, 10) + '...',
      ip,
      action: 'security.webhook.verification.failed'
    });
  }
};

export default logger;