package utils

import (
	"context"
	"io"
	"time"

	"github.com/opentracing/opentracing-go"
	"github.com/opentracing/opentracing-go/ext"
	"github.com/uber/jaeger-client-go"
	"github.com/uber/jaeger-client-go/config"
	"github.com/sirupsen/logrus"
)

// TracingConfig holds configuration for tracing
type TracingConfig struct {
	ServiceName     string
	JaegerEndpoint  string
	SamplingRate    float64
	LogSpans        bool
	Environment     string
}

// DefaultTracingConfig returns default tracing configuration
func DefaultTracingConfig() TracingConfig {
	return TracingConfig{
		ServiceName:     "shared-events",
		JaegerEndpoint:  "http://localhost:14268/api/traces",
		SamplingRate:    1.0,
		LogSpans:        false,
		Environment:     "development",
	}
}

// InitializeTracing initializes Jaeger tracing
func InitializeTracing(cfg TracingConfig, logger *logrus.Logger) (opentracing.Tracer, io.Closer, error) {
	// Create Jaeger configuration
	jaegerConfig := config.Configuration{
		ServiceName: cfg.ServiceName,
		Sampler: &config.SamplerConfig{
			Type:  jaeger.SamplerTypeConst,
			Param: cfg.SamplingRate,
		},
		Reporter: &config.ReporterConfig{
			LogSpans:            cfg.LogSpans,
			BufferFlushInterval: 1 * time.Second,
			LocalAgentHostPort:  "localhost:6831",
		},
		Tags: []opentracing.Tag{
			{Key: "environment", Value: cfg.Environment},
			{Key: "version", Value: "1.0.0"},
		},
	}

	// Create tracer
	tracer, closer, err := jaegerConfig.NewTracer(
		config.Logger(jaeger.StdLogger),
	)
	if err != nil {
		logger.WithError(err).Error("Failed to initialize Jaeger tracer")
		return nil, nil, err
	}

	// Set global tracer
	opentracing.SetGlobalTracer(tracer)

	logger.WithFields(logrus.Fields{
		"service":         cfg.ServiceName,
		"jaeger_endpoint": cfg.JaegerEndpoint,
		"sampling_rate":   cfg.SamplingRate,
	}).Info("Jaeger tracing initialized")

	return tracer, closer, nil
}

// CreateSpan creates a new span with the given operation name
func CreateSpan(operationName string) opentracing.Span {
	return opentracing.StartSpan(operationName)
}

// CreateChildSpan creates a child span from a parent span
func CreateChildSpan(parent opentracing.Span, operationName string) opentracing.Span {
	return opentracing.StartSpan(operationName, opentracing.ChildOf(parent.Context()))
}

// CreateSpanFromContext creates a span from context
func CreateSpanFromContext(ctx context.Context, operationName string) (opentracing.Span, context.Context) {
	return opentracing.StartSpanFromContext(ctx, operationName)
}

// InjectSpanContext injects span context into a carrier
func InjectSpanContext(span opentracing.Span, carrier opentracing.TextMapCarrier) error {
	return opentracing.GlobalTracer().Inject(
		span.Context(),
		opentracing.TextMap,
		carrier,
	)
}

// ExtractSpanContext extracts span context from a carrier
func ExtractSpanContext(carrier opentracing.TextMapCarrier) (opentracing.SpanContext, error) {
	return opentracing.GlobalTracer().Extract(
		opentracing.TextMap,
		carrier,
	)
}

// SetSpanTag sets a tag on a span
func SetSpanTag(span opentracing.Span, key string, value interface{}) {
	span.SetTag(key, value)
}

// SetSpanError marks a span as having an error
func SetSpanError(span opentracing.Span, err error) {
	ext.Error.Set(span, true)
	span.LogKV("error", err.Error())
}

// LogSpanEvent logs an event to a span
func LogSpanEvent(span opentracing.Span, event string, fields ...interface{}) {
	span.LogKV(append([]interface{}{"event", event}, fields...)...)
}

// FinishSpan finishes a span
func FinishSpan(span opentracing.Span) {
	span.Finish()
}

// TracedFunction wraps a function with tracing
func TracedFunction(operationName string, fn func() error) error {
	span := CreateSpan(operationName)
	defer FinishSpan(span)

	err := fn()
	if err != nil {
		SetSpanError(span, err)
	}

	return err
}

// TracedFunctionWithContext wraps a function with tracing and context
func TracedFunctionWithContext(ctx context.Context, operationName string, fn func(context.Context) error) error {
	span, ctx := CreateSpanFromContext(ctx, operationName)
	defer FinishSpan(span)

	err := fn(ctx)
	if err != nil {
		SetSpanError(span, err)
	}

	return err
}

// SpanFromContext extracts a span from context
func SpanFromContext(ctx context.Context) opentracing.Span {
	return opentracing.SpanFromContext(ctx)
}

// ContextWithSpan creates a new context with the given span
func ContextWithSpan(ctx context.Context, span opentracing.Span) context.Context {
	return opentracing.ContextWithSpan(ctx, span)
}

// GetTraceID extracts trace ID from span
func GetTraceID(span opentracing.Span) string {
	if jaegerSpan, ok := span.Context().(jaeger.SpanContext); ok {
		return jaegerSpan.TraceID().String()
	}
	return ""
}

// GetSpanID extracts span ID from span
func GetSpanID(span opentracing.Span) string {
	if jaegerSpan, ok := span.Context().(jaeger.SpanContext); ok {
		return jaegerSpan.SpanID().String()
	}
	return ""
}

// TraceableEvent adds tracing information to an event
type TraceableEvent struct {
	TraceID string `json:"trace_id,omitempty"`
	SpanID  string `json:"span_id,omitempty"`
}

// AddTracingToEvent adds tracing information to an event from span
func AddTracingToEvent(span opentracing.Span) TraceableEvent {
	return TraceableEvent{
		TraceID: GetTraceID(span),
		SpanID:  GetSpanID(span),
	}
}

// TraceMiddleware creates a tracing middleware function
func TraceMiddleware(operationName string) func(func() error) error {
	return func(next func() error) error {
		return TracedFunction(operationName, next)
	}
}

// TraceMiddlewareWithContext creates a tracing middleware function with context
func TraceMiddlewareWithContext(operationName string) func(func(context.Context) error) func(context.Context) error {
	return func(next func(context.Context) error) func(context.Context) error {
		return func(ctx context.Context) error {
			return TracedFunctionWithContext(ctx, operationName, next)
		}
	}
}