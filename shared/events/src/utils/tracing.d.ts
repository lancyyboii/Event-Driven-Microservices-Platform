import { Tracer, Span, SpanContext } from 'opentracing';
export interface TracingConfig {
    serviceName?: string;
    jaegerEndpoint?: string;
    samplingType?: 'const' | 'probabilistic' | 'ratelimiting';
    samplingParam?: number;
    logSpans?: boolean;
    flushIntervalMs?: number;
}
export declare function initializeTracing(config?: TracingConfig): Tracer;
export declare function createTracer(serviceName: string): Tracer;
export declare function getTracer(): Tracer;
export declare function createSpan(tracer: Tracer, operationName: string, parentSpan?: Span | SpanContext, tags?: Record<string, any>): Span;
export declare function extractSpanContext(tracer: Tracer, headers: Record<string, string>): SpanContext | null;
export declare function injectSpanContext(tracer: Tracer, span: Span, headers: Record<string, string>): void;
export declare function extractSpanContextFromTextMap(tracer: Tracer, textMap: Record<string, string>): SpanContext | null;
export declare function injectSpanContextIntoTextMap(tracer: Tracer, span: Span, textMap: Record<string, string>): void;
export declare function traced(operationName?: string): (target: any, propertyKey: string, descriptor: PropertyDescriptor) => PropertyDescriptor;
export declare function wrapWithTracing<T extends (...args: any[]) => any>(fn: T, operationName: string, tracer?: Tracer): T;
export declare function createChildSpan(parentSpan: Span, operationName: string, tags?: Record<string, any>): Span;
export declare function finishSpan(span: Span, error?: Error): void;
export declare function closeTracer(): Promise<void>;
export declare class ActiveSpanManager {
    private static activeSpans;
    static setActiveSpan(key: string, span: Span): void;
    static getActiveSpan(key: string): Span | undefined;
    static removeActiveSpan(key: string): void;
    static clearActiveSpans(): void;
}
//# sourceMappingURL=tracing.d.ts.map