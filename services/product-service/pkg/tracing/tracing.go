package tracing

import (
	"context"
	"fmt"
	"io"
	"time"

	"github.com/opentracing/opentracing-go"
	"github.com/opentracing/opentracing-go/ext"
	"github.com/uber/jaeger-client-go"
	"github.com/uber/jaeger-client-go/config"
)

// Tracer wraps the OpenTracing tracer
type Tracer struct {
	tracer opentracing.Tracer
	closer io.Closer
}

// NewTracer creates a new Jaeger tracer
func NewTracer(serviceName, jaegerEndpoint string) (*Tracer, error) {
	cfg := config.Configuration{
		ServiceName: serviceName,
		Sampler: &config.SamplerConfig{
			Type:  jaeger.SamplerTypeConst,
			Param: 1,
		},
		Reporter: &config.ReporterConfig{
			LogSpans:            true,
			BufferFlushInterval: 1 * time.Second,
			LocalAgentHostPort:  jaegerEndpoint,
		},
	}

	tracer, closer, err := cfg.NewTracer()
	if err != nil {
		return nil, fmt.Errorf("failed to create tracer: %w", err)
	}

	opentracing.SetGlobalTracer(tracer)

	return &Tracer{
		tracer: tracer,
		closer: closer,
	}, nil
}

// Close closes the tracer
func (t *Tracer) Close() error {
	return t.closer.Close()
}

// StartSpan starts a new span
func (t *Tracer) StartSpan(operationName string, opts ...opentracing.StartSpanOption) opentracing.Span {
	return t.tracer.StartSpan(operationName, opts...)
}

// StartSpanFromContext starts a new span from context
func (t *Tracer) StartSpanFromContext(ctx context.Context, operationName string, opts ...opentracing.StartSpanOption) (opentracing.Span, context.Context) {
	return opentracing.StartSpanFromContext(ctx, operationName, opts...)
}

// SpanFromContext returns the span from context
func SpanFromContext(ctx context.Context) opentracing.Span {
	return opentracing.SpanFromContext(ctx)
}

// ContextWithSpan returns a new context with the span
func ContextWithSpan(ctx context.Context, span opentracing.Span) context.Context {
	return opentracing.ContextWithSpan(ctx, span)
}

// TraceHTTPRequest traces an HTTP request
func TraceHTTPRequest(span opentracing.Span, method, url string, statusCode int) {
	ext.HTTPMethod.Set(span, method)
	ext.HTTPUrl.Set(span, url)
	ext.HTTPStatusCode.Set(span, uint16(statusCode))
	
	if statusCode >= 400 {
		ext.Error.Set(span, true)
	}
}

// TraceDBOperation traces a database operation
func TraceDBOperation(span opentracing.Span, dbType, operation, collection string) {
	ext.DBType.Set(span, dbType)
	ext.DBStatement.Set(span, operation)
	span.SetTag("db.collection", collection)
}

// TraceKafkaOperation traces a Kafka operation
func TraceKafkaOperation(span opentracing.Span, operation, topic string, partition int) {
	span.SetTag("messaging.system", "kafka")
	span.SetTag("messaging.operation", operation)
	span.SetTag("messaging.destination", topic)
	span.SetTag("messaging.kafka.partition", partition)
}

// TraceError traces an error
func TraceError(span opentracing.Span, err error) {
	ext.Error.Set(span, true)
	span.SetTag("error.message", err.Error())
}

// SetSpanTag sets a tag on the span
func SetSpanTag(span opentracing.Span, key string, value interface{}) {
	span.SetTag(key, value)
}

// LogSpanEvent logs an event on the span
func LogSpanEvent(span opentracing.Span, event string, fields map[string]interface{}) {
	span.LogKV(append([]interface{}{"event", event}, flattenFields(fields)...)...)
}

// flattenFields converts a map to a slice of key-value pairs
func flattenFields(fields map[string]interface{}) []interface{} {
	result := make([]interface{}, 0, len(fields)*2)
	for k, v := range fields {
		result = append(result, k, v)
	}
	return result
}

// GetTraceID returns the trace ID from the span
func GetTraceID(span opentracing.Span) string {
	if jaegerSpan, ok := span.Context().(jaeger.SpanContext); ok {
		return jaegerSpan.TraceID().String()
	}
	return ""
}

// GetSpanID returns the span ID from the span
func GetSpanID(span opentracing.Span) string {
	if jaegerSpan, ok := span.Context().(jaeger.SpanContext); ok {
		return jaegerSpan.SpanID().String()
	}
	return ""
}

// InjectSpanContext injects the span context into a carrier
func InjectSpanContext(span opentracing.Span, format interface{}, carrier interface{}) error {
	return opentracing.GlobalTracer().Inject(
		span.Context(),
		format,
		carrier,
	)
}

// ExtractSpanContext extracts the span context from a carrier
func ExtractSpanContext(format interface{}, carrier interface{}) (opentracing.SpanContext, error) {
	return opentracing.GlobalTracer().Extract(format, carrier)
}

// StartChildSpan starts a child span
func StartChildSpan(parentSpan opentracing.Span, operationName string) opentracing.Span {
	return opentracing.StartSpan(
		operationName,
		opentracing.ChildOf(parentSpan.Context()),
	)
}

// FinishSpan finishes a span with optional error
func FinishSpan(span opentracing.Span, err error) {
	if err != nil {
		TraceError(span, err)
	}
	span.Finish()
}