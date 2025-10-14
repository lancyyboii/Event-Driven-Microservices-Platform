package tracing

import (
	"io"
	"log"

	"github.com/opentracing/opentracing-go"
	"github.com/uber/jaeger-client-go"
	"github.com/uber/jaeger-client-go/config"
)

// Config holds the configuration for distributed tracing
type Config struct {
	ServiceName     string
	JaegerEndpoint  string
	SamplingRate    float64
	LogSpans        bool
}

// InitTracer initializes Jaeger tracer
func InitTracer(cfg Config) (opentracing.Tracer, io.Closer, error) {
	jaegerConfig := config.Configuration{
		ServiceName: cfg.ServiceName,
		Sampler: &config.SamplerConfig{
			Type:  jaeger.SamplerTypeConst,
			Param: cfg.SamplingRate,
		},
		Reporter: &config.ReporterConfig{
			LogSpans:           cfg.LogSpans,
			LocalAgentHostPort: cfg.JaegerEndpoint,
		},
	}

	tracer, closer, err := jaegerConfig.NewTracer(
		config.Logger(jaeger.StdLogger),
	)
	if err != nil {
		return nil, nil, err
	}

	opentracing.SetGlobalTracer(tracer)
	log.Printf("Jaeger tracer initialized for service: %s", cfg.ServiceName)
	
	return tracer, closer, nil
}

// DefaultConfig returns a default tracing configuration
func DefaultConfig(serviceName string) Config {
	return Config{
		ServiceName:    serviceName,
		JaegerEndpoint: "localhost:6831",
		SamplingRate:   1.0, // Sample all traces in development
		LogSpans:       true,
	}
}