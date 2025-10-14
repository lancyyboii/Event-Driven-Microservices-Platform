import winston from 'winston';
export interface LoggerConfig {
    level?: string;
    service?: string;
    environment?: string;
    enableConsole?: boolean;
    enableFile?: boolean;
    filename?: string;
}
export declare function createLogger(module: string, config?: LoggerConfig): winston.Logger;
export declare const logger: winston.Logger;
export declare const LogLevel: {
    readonly ERROR: "error";
    readonly WARN: "warn";
    readonly INFO: "info";
    readonly HTTP: "http";
    readonly VERBOSE: "verbose";
    readonly DEBUG: "debug";
    readonly SILLY: "silly";
};
export declare function createChildLogger(parentLogger: winston.Logger, context: Record<string, any>): winston.Logger;
export declare function logPerformance(logger: winston.Logger, operation: string, startTime: number, metadata?: Record<string, any>): void;
export declare function createPerformanceTimer(logger: winston.Logger, operation: string): () => void;
export declare function safeStringify(obj: any, maxDepth?: number): string;
//# sourceMappingURL=logger.d.ts.map