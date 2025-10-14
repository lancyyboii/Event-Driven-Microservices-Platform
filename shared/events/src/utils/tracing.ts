import { initTracer, JaegerTracer } from 'jaeger-client';
import { Tracer, Span, SpanContext, FORMAT_HTTP_HEADERS, FORMAT_TEXT_MAP } from 'opentracing';

export interface TracingConfig {
  serviceName?: string;
  jaegerEndpoint?: string;
  samplingType?: 'const' | 'probabilistic' | 'ratelimiting';
  samplingParam?: number;
  logSpans?: boolean;
  flushIntervalMs?: number;
}

const defaultConfig: TracingConfig = {
  serviceName: process.env.SERVICE_NAME || 'unknown-service',
  jaegerEndpoint: process.env.JAEGER_ENDPOINT || 'http://localhost:14268/api/traces',
  samplingType: 'const',
  samplingParam: 1,
  logSpans: false,
  flushIntervalMs: 5000,
};

let globalTracer: Tracer | null = null;

export function initializeTracing(config: TracingConfig = {}): Tracer {
  if (globalTracer) {
    return globalTracer;
  }

  const finalConfig = { ...defaultConfig, ...config };
  
  const tracingConfig = {
    serviceName: finalConfig.serviceName!,
    sampler: {
      type: finalConfig.samplingType!,
      param: finalConfig.samplingParam!,
    },
    reporter: {
      logSpans: finalConfig.logSpans!,
      agentHost: process.env.JAEGER_AGENT_HOST || 'localhost',
      agentPort: parseInt(process.env.JAEGER_AGENT_PORT || '6832'),
      collectorEndpoint: finalConfig.jaegerEndpoint!,
      flushIntervalMs: finalConfig.flushIntervalMs!,
    },
    tags: {
      version: process.env.SERVICE_VERSION || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
    },
  };

  const tracer = initTracer(tracingConfig, {
    logger: {
      info: (msg: string) => console.log(`[Jaeger] ${msg}`),
      error: (msg: string) => console.error(`[Jaeger] ${msg}`),
    },
  });

  if (!tracer) {
    throw new Error('Failed to initialize Jaeger tracer');
  }

  globalTracer = tracer as JaegerTracer;
  return globalTracer;
}

export function createTracer(serviceName: string): Tracer {
  if (!globalTracer) {
    return initializeTracing({ serviceName });
  }
  return globalTracer;
}

export function getTracer(): Tracer {
  if (!globalTracer) {
    throw new Error('Tracer not initialized. Call initializeTracing() first.');
  }
  return globalTracer;
}

// Utility function to create a span with common tags
export function createSpan(
  tracer: Tracer,
  operationName: string,
  parentSpan?: Span | SpanContext,
  tags?: Record<string, any>
): Span {
  const spanOptions: any = {};
  
  if (parentSpan) {
    spanOptions.childOf = parentSpan;
  }
  
  if (tags) {
    spanOptions.tags = tags;
  }

  const span = tracer.startSpan(operationName, spanOptions);
  
  // Add common tags
  span.setTag('service.name', process.env.SERVICE_NAME || 'unknown-service');
  span.setTag('service.version', process.env.SERVICE_VERSION || '1.0.0');
  span.setTag('environment', process.env.NODE_ENV || 'development');
  
  return span;
}

// Utility function to extract span context from HTTP headers
export function extractSpanContext(
  tracer: Tracer,
  headers: Record<string, string>
): SpanContext | null {
  try {
    return tracer.extract(FORMAT_HTTP_HEADERS, headers);
  } catch (error) {
    console.warn('Failed to extract span context from headers:', error instanceof Error ? error.message : String(error));
    return null;
  }
}

// Utility function to inject span context into HTTP headers
export function injectSpanContext(
  tracer: Tracer,
  span: Span,
  headers: Record<string, string>
): void {
  try {
    tracer.inject(span.context(), FORMAT_HTTP_HEADERS, headers);
  } catch (error) {
    console.warn('Failed to inject span context into headers:', error instanceof Error ? error.message : String(error));
  }
}

// Utility function to extract span context from text map (e.g., Kafka headers)
export function extractSpanContextFromTextMap(
  tracer: Tracer,
  textMap: Record<string, string>
): SpanContext | null {
  try {
    return tracer.extract(FORMAT_TEXT_MAP, textMap);
  } catch (error) {
    console.warn('Failed to extract span context from text map:', error instanceof Error ? error.message : String(error));
    return null;
  }
}

// Utility function to inject span context into text map (e.g., Kafka headers)
export function injectSpanContextIntoTextMap(
  tracer: Tracer,
  span: Span,
  textMap: Record<string, string>
): void {
  try {
    tracer.inject(span.context(), FORMAT_TEXT_MAP, textMap);
  } catch (error) {
    console.warn('Failed to inject span context into text map:', error instanceof Error ? error.message : String(error));
  }
}

// Decorator for tracing async functions
export function traced(operationName?: string) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    const spanName = operationName || `${target.constructor.name}.${propertyKey}`;

    descriptor.value = async function (...args: any[]) {
      const tracer = getTracer();
      const span = createSpan(tracer, spanName);
      
      try {
        span.setTag('method.name', propertyKey);
        span.setTag('class.name', target.constructor.name);
        
        const result = await originalMethod.apply(this, args);
        span.setTag('success', true);
        return result;
      } catch (error) {
        span.setTag('error', true);
        span.setTag('error.message', error instanceof Error ? error.message : String(error));
        span.setTag('error.name', error instanceof Error ? error.name : 'Unknown');
        throw error;
      } finally {
        span.finish();
      }
    };

    return descriptor;
  };
}

// Utility function to wrap a function with tracing
export function wrapWithTracing<T extends (...args: any[]) => any>(
  fn: T,
  operationName: string,
  tracer?: Tracer
): T {
  const activeTracer = tracer || getTracer();
  
  return ((...args: any[]) => {
    const span = createSpan(activeTracer, operationName);
    
    try {
      const result = fn(...args);
      
      // Handle both sync and async functions
      if (result && typeof result.then === 'function') {
        return result
          .then((value: any) => {
            span.setTag('success', true);
            span.finish();
            return value;
          })
          .catch((error: any) => {
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            span.finish();
            throw error;
          });
      } else {
        span.setTag('success', true);
        span.finish();
        return result;
      }
    } catch (error) {
      span.setTag('error', true);
      span.setTag('error.message', error instanceof Error ? error.message : String(error));
      span.finish();
      throw error;
    }
  }) as T;
}

// Utility function to create a child span
export function createChildSpan(
  parentSpan: Span,
  operationName: string,
  tags?: Record<string, any>
): Span {
  const tracer = getTracer();
  return createSpan(tracer, operationName, parentSpan, tags);
}

// Utility function to finish span with error handling
export function finishSpan(span: Span, error?: Error): void {
  if (error) {
    span.setTag('error', true);
    span.setTag('error.message', error.message);
    span.setTag('error.name', error.name);
    if (error.stack) {
      span.setTag('error.stack', error.stack);
    }
  } else {
    span.setTag('success', true);
  }
  
  span.finish();
}

// Utility function to close the tracer (call on application shutdown)
export async function closeTracer(): Promise<void> {
  if (globalTracer && typeof (globalTracer as any).close === 'function') {
    await (globalTracer as any).close();
  }
}

// Context manager for spans
export class ActiveSpanManager {
  private static activeSpans = new Map<string, Span>();

  static setActiveSpan(key: string, span: Span): void {
    this.activeSpans.set(key, span);
  }

  static getActiveSpan(key: string): Span | undefined {
    return this.activeSpans.get(key);
  }

  static removeActiveSpan(key: string): void {
    this.activeSpans.delete(key);
  }

  static clearActiveSpans(): void {
    this.activeSpans.clear();
  }
}