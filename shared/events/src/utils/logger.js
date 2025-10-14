"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LogLevel = exports.logger = void 0;
exports.createLogger = createLogger;
exports.createChildLogger = createChildLogger;
exports.logPerformance = logPerformance;
exports.createPerformanceTimer = createPerformanceTimer;
exports.safeStringify = safeStringify;
const winston_1 = __importDefault(require("winston"));
const defaultConfig = {
    level: process.env.LOG_LEVEL || 'info',
    service: process.env.SERVICE_NAME || 'unknown-service',
    environment: process.env.NODE_ENV || 'development',
    enableConsole: true,
    enableFile: false,
};
function createLogger(module, config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    const formats = [
        winston_1.default.format.timestamp(),
        winston_1.default.format.errors({ stack: true }),
        winston_1.default.format.json(),
    ];
    if (finalConfig.environment === 'development' && finalConfig.enableConsole) {
        formats.unshift(winston_1.default.format.colorize());
    }
    const transports = [];
    if (finalConfig.enableConsole) {
        transports.push(new winston_1.default.transports.Console({
            format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.simple(), winston_1.default.format.printf(({ timestamp, level, message, service, module: mod, ...meta }) => {
                const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
                return `${timestamp} [${service}:${mod}] ${level}: ${message} ${metaStr}`;
            })),
        }));
    }
    if (finalConfig.enableFile && finalConfig.filename) {
        transports.push(new winston_1.default.transports.File({
            filename: finalConfig.filename,
            format: winston_1.default.format.combine(...formats),
        }));
    }
    const logger = winston_1.default.createLogger({
        level: finalConfig.level || 'info',
        defaultMeta: {
            service: finalConfig.service,
            module,
            environment: finalConfig.environment,
        },
        format: winston_1.default.format.combine(...formats),
        transports,
    });
    logger.exceptions.handle(new winston_1.default.transports.Console({
        format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.simple()),
    }));
    logger.rejections.handle(new winston_1.default.transports.Console({
        format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.simple()),
    }));
    return logger;
}
exports.logger = createLogger('shared-events');
exports.LogLevel = {
    ERROR: 'error',
    WARN: 'warn',
    INFO: 'info',
    HTTP: 'http',
    VERBOSE: 'verbose',
    DEBUG: 'debug',
    SILLY: 'silly',
};
function createChildLogger(parentLogger, context) {
    return parentLogger.child(context);
}
function logPerformance(logger, operation, startTime, metadata) {
    const duration = Date.now() - startTime;
    logger.info(`Performance: ${operation}`, {
        operation,
        duration,
        ...metadata,
    });
}
function createPerformanceTimer(logger, operation) {
    const startTime = Date.now();
    return (metadata) => {
        logPerformance(logger, operation, startTime, metadata);
    };
}
function safeStringify(obj, maxDepth = 3) {
    const seen = new WeakSet();
    function replacer(_key, value, depth = 0) {
        if (depth > maxDepth) {
            return '[Max Depth Reached]';
        }
        if (value === null)
            return null;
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
                return value.map((item, index) => replacer(index.toString(), item, depth + 1));
            }
            const result = {};
            for (const [k, v] of Object.entries(value)) {
                result[k] = replacer(k, v, depth + 1);
            }
            return result;
        }
        return value;
    }
    try {
        return JSON.stringify(obj, (key, value) => replacer(key, value));
    }
    catch (error) {
        return `[Stringify Error: ${error instanceof Error ? error.message : String(error)}]`;
    }
}
//# sourceMappingURL=logger.js.map