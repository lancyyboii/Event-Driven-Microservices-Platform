package utils

import (
	"os"
	"time"

	"github.com/sirupsen/logrus"
)

// LogLevel represents the logging level
type LogLevel string

const (
	LogLevelDebug LogLevel = "debug"
	LogLevelInfo  LogLevel = "info"
	LogLevelWarn  LogLevel = "warn"
	LogLevelError LogLevel = "error"
	LogLevelFatal LogLevel = "fatal"
	LogLevelPanic LogLevel = "panic"
)

// LoggerConfig holds configuration for logger
type LoggerConfig struct {
	Level       LogLevel
	Format      string // "json" or "text"
	Service     string
	Version     string
	Environment string
}

// DefaultLoggerConfig returns default logger configuration
func DefaultLoggerConfig() LoggerConfig {
	return LoggerConfig{
		Level:       LogLevelInfo,
		Format:      "json",
		Service:     "shared-events",
		Version:     "1.0.0",
		Environment: "development",
	}
}

// CreateLogger creates a new logger with the given configuration
func CreateLogger(config LoggerConfig) *logrus.Logger {
	logger := logrus.New()

	// Set log level
	switch config.Level {
	case LogLevelDebug:
		logger.SetLevel(logrus.DebugLevel)
	case LogLevelInfo:
		logger.SetLevel(logrus.InfoLevel)
	case LogLevelWarn:
		logger.SetLevel(logrus.WarnLevel)
	case LogLevelError:
		logger.SetLevel(logrus.ErrorLevel)
	case LogLevelFatal:
		logger.SetLevel(logrus.FatalLevel)
	case LogLevelPanic:
		logger.SetLevel(logrus.PanicLevel)
	default:
		logger.SetLevel(logrus.InfoLevel)
	}

	// Set formatter
	if config.Format == "json" {
		logger.SetFormatter(&logrus.JSONFormatter{
			TimestampFormat: time.RFC3339,
			FieldMap: logrus.FieldMap{
				logrus.FieldKeyTime:  "timestamp",
				logrus.FieldKeyLevel: "level",
				logrus.FieldKeyMsg:   "message",
			},
		})
	} else {
		logger.SetFormatter(&logrus.TextFormatter{
			FullTimestamp:   true,
			TimestampFormat: time.RFC3339,
		})
	}

	// Set output
	logger.SetOutput(os.Stdout)

	// Add default fields
	logger = logger.WithFields(logrus.Fields{
		"service":     config.Service,
		"version":     config.Version,
		"environment": config.Environment,
	}).Logger

	return logger
}

// CreateChildLogger creates a child logger with additional fields
func CreateChildLogger(parent *logrus.Logger, fields logrus.Fields) *logrus.Entry {
	return parent.WithFields(fields)
}

// PerformanceTimer helps measure performance
type PerformanceTimer struct {
	start  time.Time
	logger *logrus.Logger
	name   string
	fields logrus.Fields
}

// NewPerformanceTimer creates a new performance timer
func NewPerformanceTimer(logger *logrus.Logger, name string, fields logrus.Fields) *PerformanceTimer {
	return &PerformanceTimer{
		start:  time.Now(),
		logger: logger,
		name:   name,
		fields: fields,
	}
}

// Finish logs the elapsed time
func (pt *PerformanceTimer) Finish() {
	elapsed := time.Since(pt.start)
	
	logFields := logrus.Fields{
		"operation": pt.name,
		"duration":  elapsed.String(),
		"duration_ms": elapsed.Nanoseconds() / int64(time.Millisecond),
	}
	
	// Merge with additional fields
	for k, v := range pt.fields {
		logFields[k] = v
	}
	
	pt.logger.WithFields(logFields).Info("Operation completed")
}

// LogPerformance is a helper function to log performance of a function
func LogPerformance(logger *logrus.Logger, name string, fields logrus.Fields, fn func()) {
	timer := NewPerformanceTimer(logger, name, fields)
	defer timer.Finish()
	fn()
}

// SafeStringify safely converts any value to string for logging
func SafeStringify(v interface{}) string {
	if v == nil {
		return "<nil>"
	}
	
	switch val := v.(type) {
	case string:
		return val
	case error:
		return val.Error()
	default:
		return logrus.Fields{"value": v}.String()
	}
}

// WithTracing adds tracing information to log fields
func WithTracing(fields logrus.Fields, traceID, spanID string) logrus.Fields {
	if fields == nil {
		fields = make(logrus.Fields)
	}
	
	if traceID != "" {
		fields["trace_id"] = traceID
	}
	
	if spanID != "" {
		fields["span_id"] = spanID
	}
	
	return fields
}

// WithCorrelation adds correlation information to log fields
func WithCorrelation(fields logrus.Fields, correlationID, causationID string) logrus.Fields {
	if fields == nil {
		fields = make(logrus.Fields)
	}
	
	if correlationID != "" {
		fields["correlation_id"] = correlationID
	}
	
	if causationID != "" {
		fields["causation_id"] = causationID
	}
	
	return fields
}

// WithUser adds user information to log fields
func WithUser(fields logrus.Fields, userID, sessionID string) logrus.Fields {
	if fields == nil {
		fields = make(logrus.Fields)
	}
	
	if userID != "" {
		fields["user_id"] = userID
	}
	
	if sessionID != "" {
		fields["session_id"] = sessionID
	}
	
	return fields
}