import winston from 'winston';

export interface LoggerConfig {
  level?: string;
  service?: string;
  environment?: string;
  enableConsole?: boolean;
  enableFile?: boolean;
  filename?: string;
}

const defaultConfig: LoggerConfig = {
  level: process.env.LOG_LEVEL || 'info',
  service: process.env.SERVICE_NAME || 'unknown-service',
  environment: process.env.NODE_ENV || 'development',
  enableConsole: true,
  enableFile: false,
};

export function createLogger(module: string, config: LoggerConfig = {}): winston.Logger {
  const finalConfig = { ...defaultConfig, ...config };
  
  const formats = [
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  ];

  // Add colorization for console in development
  if (finalConfig.environment === 'development' && finalConfig.enableConsole) {
    formats.unshift(winston.format.colorize());
  }

  const transports: winston.transport[] = [];

  // Console transport
  if (finalConfig.enableConsole) {
    transports.push(
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.simple(),
          winston.format.printf(({ timestamp, level, message, service, module: mod, ...meta }) => {
            const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
            return `${timestamp} [${service}:${mod}] ${level}: ${message} ${metaStr}`;
          })
        ),
      })
    );
  }

  // File transport
  if (finalConfig.enableFile && finalConfig.filename) {
    transports.push(
      new winston.transports.File({
        filename: finalConfig.filename,
        format: winston.format.combine(...formats),
      })
    );
  }

  const logger = winston.createLogger({
    level: finalConfig.level || 'info',
    defaultMeta: {
      service: finalConfig.service,
      module,
      environment: finalConfig.environment,
    },
    format: winston.format.combine(...formats),
    transports,
  });

  // Handle uncaught exceptions and unhandled rejections
  logger.exceptions.handle(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      ),
    })
  );

  logger.rejections.handle(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      ),
    })
  );

  return logger;
}

// Create a default logger instance
export const logger = createLogger('shared-events');

// Export log levels for convenience
export const LogLevel = {
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  HTTP: 'http',
  VERBOSE: 'verbose',
  DEBUG: 'debug',
  SILLY: 'silly',
} as const;

// Utility function to create child logger with additional context
export function createChildLogger(
  parentLogger: winston.Logger,
  context: Record<string, any>
): winston.Logger {
  return parentLogger.child(context);
}

// Utility function to log performance metrics
export function logPerformance(
  logger: winston.Logger,
  operation: string,
  startTime: number,
  metadata?: Record<string, any>
): void {
  const duration = Date.now() - startTime;
  logger.info(`Performance: ${operation}`, {
    operation,
    duration,
    ...metadata,
  });
}

// Utility function to create a performance timer
export function createPerformanceTimer(
  logger: winston.Logger,
  operation: string
): () => void {
  const startTime = Date.now();
  return (metadata?: Record<string, any>) => {
    logPerformance(logger, operation, startTime, metadata);
  };
}

// Utility function to safely stringify objects for logging
export function safeStringify(obj: any, maxDepth = 3): string {
  const seen = new WeakSet();
  
  function replacer(_key: string, value: any, depth = 0): any {
    if (depth > maxDepth) {
      return '[Max Depth Reached]';
    }
    
    if (value === null) return null;
    
    if (typeof value === 'object') {
      if (seen.has(value)) {
        return '[Circular Reference]';
      }
      seen.add(value);
      
      if (value instanceof Error) {
        return {
          name: value.name,
          message: value.message,
          stack: value.stack,
        };
      }
      
      if (value instanceof Date) {
        return value.toISOString();
      }
      
      if (Array.isArray(value)) {
        return value.map((item, index) => 
          replacer(index.toString(), item, depth + 1)
        );
      }
      
      const result: any = {};
      for (const [k, v] of Object.entries(value)) {
        result[k] = replacer(k, v, depth + 1);
      }
      return result;
    }
    
    return value;
  }
  
  try {
    return JSON.stringify(obj, (key, value) => replacer(key, value));
  } catch (error) {
    return `[Stringify Error: ${error instanceof Error ? error.message : String(error)}]`;
  }
}