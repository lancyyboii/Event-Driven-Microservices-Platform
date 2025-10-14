"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActiveSpanManager = void 0;
exports.initializeTracing = initializeTracing;
exports.createTracer = createTracer;
exports.getTracer = getTracer;
exports.createSpan = createSpan;
exports.extractSpanContext = extractSpanContext;
exports.injectSpanContext = injectSpanContext;
exports.extractSpanContextFromTextMap = extractSpanContextFromTextMap;
exports.injectSpanContextIntoTextMap = injectSpanContextIntoTextMap;
exports.traced = traced;
exports.wrapWithTracing = wrapWithTracing;
exports.createChildSpan = createChildSpan;
exports.finishSpan = finishSpan;
exports.closeTracer = closeTracer;
const jaeger_client_1 = require("jaeger-client");
const opentracing_1 = require("opentracing");
const defaultConfig = {
    serviceName: process.env.SERVICE_NAME || 'unknown-service',
    jaegerEndpoint: process.env.JAEGER_ENDPOINT || 'http://localhost:14268/api/traces',
    samplingType: 'const',
    samplingParam: 1,
    logSpans: false,
    flushIntervalMs: 5000,
};
let globalTracer = null;
function initializeTracing(config = {}) {
    if (globalTracer) {
        return globalTracer;
    }
    const finalConfig = { ...defaultConfig, ...config };
    const tracingConfig = {
        serviceName: finalConfig.serviceName,
        sampler: {
            type: finalConfig.samplingType,
            param: finalConfig.samplingParam,
        },
        reporter: {
            logSpans: finalConfig.logSpans,
            agentHost: process.env.JAEGER_AGENT_HOST || 'localhost',
            agentPort: parseInt(process.env.JAEGER_AGENT_PORT || '6832'),
            collectorEndpoint: finalConfig.jaegerEndpoint,
            flushIntervalMs: finalConfig.flushIntervalMs,
        },
        tags: {
            version: process.env.SERVICE_VERSION || '1.0.0',
            environment: process.env.NODE_ENV || 'development',
        },
    };
    const tracer = (0, jaeger_client_1.initTracer)(tracingConfig, {
        logger: {
            info: (msg) => console.log(`[Jaeger] ${msg}`),
            error: (msg) => console.error(`[Jaeger] ${msg}`),
        },
    });
    if (!tracer) {
        throw new Error('Failed to initialize Jaeger tracer');
    }
    globalTracer = tracer;
    return globalTracer;
}
function createTracer(serviceName) {
    if (!globalTracer) {
        return initializeTracing({ serviceName });
    }
    return globalTracer;
}
function getTracer() {
    if (!globalTracer) {
        throw new Error('Tracer not initialized. Call initializeTracing() first.');
    }
    return globalTracer;
}
function createSpan(tracer, operationName, parentSpan, tags) {
    const spanOptions = {};
    if (parentSpan) {
        spanOptions.childOf = parentSpan;
    }
    if (tags) {
        spanOptions.tags = tags;
    }
    const span = tracer.startSpan(operationName, spanOptions);
    span.setTag('service.name', process.env.SERVICE_NAME || 'unknown-service');
    span.setTag('service.version', process.env.SERVICE_VERSION || '1.0.0');
    span.setTag('environment', process.env.NODE_ENV || 'development');
    return span;
}
function extractSpanContext(tracer, headers) {
    try {
        return tracer.extract(opentracing_1.FORMAT_HTTP_HEADERS, headers);
    }
    catch (error) {
        console.warn('Failed to extract span context from headers:', error instanceof Error ? error.message : String(error));
        return null;
    }
}
function injectSpanContext(tracer, span, headers) {
    try {
        tracer.inject(span.context(), opentracing_1.FORMAT_HTTP_HEADERS, headers);
    }
    catch (error) {
        console.warn('Failed to inject span context into headers:', error instanceof Error ? error.message : String(error));
    }
}
function extractSpanContextFromTextMap(tracer, textMap) {
    try {
        return tracer.extract(opentracing_1.FORMAT_TEXT_MAP, textMap);
    }
    catch (error) {
        console.warn('Failed to extract span context from text map:', error instanceof Error ? error.message : String(error));
        return null;
    }
}
function injectSpanContextIntoTextMap(tracer, span, textMap) {
    try {
        tracer.inject(span.context(), opentracing_1.FORMAT_TEXT_MAP, textMap);
    }
    catch (error) {
        console.warn('Failed to inject span context into text map:', error instanceof Error ? error.message : String(error));
    }
}
function traced(operationName) {
    return function (target, propertyKey, descriptor) {
        const originalMethod = descriptor.value;
        const spanName = operationName || `${target.constructor.name}.${propertyKey}`;
        descriptor.value = async function (...args) {
            const tracer = getTracer();
            const span = createSpan(tracer, spanName);
            try {
                span.setTag('method.name', propertyKey);
                span.setTag('class.name', target.constructor.name);
                const result = await originalMethod.apply(this, args);
                span.setTag('success', true);
                return result;
            }
            catch (error) {
                span.setTag('error', true);
                span.setTag('error.message', error instanceof Error ? error.message : String(error));
                span.setTag('error.name', error instanceof Error ? error.name : 'Unknown');
                throw error;
            }
            finally {
                span.finish();
            }
        };
        return descriptor;
    };
}
function wrapWithTracing(fn, operationName, tracer) {
    const activeTracer = tracer || getTracer();
    return ((...args) => {
        const span = createSpan(activeTracer, operationName);
        try {
            const result = fn(...args);
            if (result && typeof result.then === 'function') {
                return result
                    .then((value) => {
                    span.setTag('success', true);
                    span.finish();
                    return value;
                })
                    .catch((error) => {
                    span.setTag('error', true);
                    span.setTag('error.message', error instanceof Error ? error.message : String(error));
                    span.finish();
                    throw error;
                });
            }
            else {
                span.setTag('success', true);
                span.finish();
                return result;
            }
        }
        catch (error) {
            span.setTag('error', true);
            span.setTag('error.message', error instanceof Error ? error.message : String(error));
            span.finish();
            throw error;
        }
    });
}
function createChildSpan(parentSpan, operationName, tags) {
    const tracer = getTracer();
    return createSpan(tracer, operationName, parentSpan, tags);
}
function finishSpan(span, error) {
    if (error) {
        span.setTag('error', true);
        span.setTag('error.message', error.message);
        span.setTag('error.name', error.name);
        if (error.stack) {
            span.setTag('error.stack', error.stack);
        }
    }
    else {
        span.setTag('success', true);
    }
    span.finish();
}
async function closeTracer() {
    if (globalTracer && typeof globalTracer.close === 'function') {
        await globalTracer.close();
    }
}
class ActiveSpanManager {
    static setActiveSpan(key, span) {
        this.activeSpans.set(key, span);
    }
    static getActiveSpan(key) {
        return this.activeSpans.get(key);
    }
    static removeActiveSpan(key) {
        this.activeSpans.delete(key);
    }
    static clearActiveSpans() {
        this.activeSpans.clear();
    }
}
exports.ActiveSpanManager = ActiveSpanManager;
ActiveSpanManager.activeSpans = new Map();
//# sourceMappingURL=tracing.js.map