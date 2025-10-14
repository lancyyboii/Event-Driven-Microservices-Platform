package logger

import (
	"os"
	"strings"

	"github.com/sirupsen/logrus"
)

// Logger wraps logrus.Logger with additional functionality
type Logger struct {
	*logrus.Logger
}

// NewLogger creates a new logger instance
func NewLogger(level, serviceName string) *Logger {
	logger := logrus.New()

	// Set log level
	logLevel, err := logrus.ParseLevel(strings.ToLower(level))
	if err != nil {
		logLevel = logrus.InfoLevel
	}
	logger.SetLevel(logLevel)

	// Set formatter
	logger.SetFormatter(&logrus.JSONFormatter{
		TimestampFormat: "2006-01-02T15:04:05.000Z07:00",
		FieldMap: logrus.FieldMap{
			logrus.FieldKeyTime:  "timestamp",
			logrus.FieldKeyLevel: "level",
			logrus.FieldKeyMsg:   "message",
		},
	})

	// Set output
	logger.SetOutput(os.Stdout)

	// Add default fields
	logger = logger.WithFields(logrus.Fields{
		"service": serviceName,
	}).Logger

	return &Logger{Logger: logger}
}

// WithRequestID adds request ID to the logger context
func (l *Logger) WithRequestID(requestID string) *logrus.Entry {
	return l.WithField("request_id", requestID)
}

// WithUserID adds user ID to the logger context
func (l *Logger) WithUserID(userID string) *logrus.Entry {
	return l.WithField("user_id", userID)
}

// WithCorrelationID adds correlation ID to the logger context
func (l *Logger) WithCorrelationID(correlationID string) *logrus.Entry {
	return l.WithField("correlation_id", correlationID)
}

// WithTraceID adds trace ID to the logger context
func (l *Logger) WithTraceID(traceID string) *logrus.Entry {
	return l.WithField("trace_id", traceID)
}

// WithSpanID adds span ID to the logger context
func (l *Logger) WithSpanID(spanID string) *logrus.Entry {
	return l.WithField("span_id", spanID)
}

// WithOperation adds operation name to the logger context
func (l *Logger) WithOperation(operation string) *logrus.Entry {
	return l.WithField("operation", operation)
}

// WithComponent adds component name to the logger context
func (l *Logger) WithComponent(component string) *logrus.Entry {
	return l.WithField("component", component)
}

// WithDuration adds duration to the logger context
func (l *Logger) WithDuration(duration string) *logrus.Entry {
	return l.WithField("duration", duration)
}

// WithHTTPMethod adds HTTP method to the logger context
func (l *Logger) WithHTTPMethod(method string) *logrus.Entry {
	return l.WithField("http_method", method)
}

// WithHTTPPath adds HTTP path to the logger context
func (l *Logger) WithHTTPPath(path string) *logrus.Entry {
	return l.WithField("http_path", path)
}

// WithHTTPStatus adds HTTP status code to the logger context
func (l *Logger) WithHTTPStatus(status int) *logrus.Entry {
	return l.WithField("http_status", status)
}

// WithProductID adds product ID to the logger context
func (l *Logger) WithProductID(productID string) *logrus.Entry {
	return l.WithField("product_id", productID)
}

// WithCategoryID adds category ID to the logger context
func (l *Logger) WithCategoryID(categoryID string) *logrus.Entry {
	return l.WithField("category_id", categoryID)
}

// WithSKU adds SKU to the logger context
func (l *Logger) WithSKU(sku string) *logrus.Entry {
	return l.WithField("sku", sku)
}

// LogRequest logs an HTTP request
func (l *Logger) LogRequest(method, path, userAgent, clientIP string, statusCode int, duration string) {
	l.WithFields(logrus.Fields{
		"http_method":    method,
		"http_path":      path,
		"http_status":    statusCode,
		"user_agent":     userAgent,
		"client_ip":      clientIP,
		"response_time":  duration,
	}).Info("HTTP request processed")
}

// LogError logs an error with context
func (l *Logger) LogError(err error, operation string, context map[string]interface{}) {
	entry := l.WithError(err).WithField("operation", operation)
	
	for key, value := range context {
		entry = entry.WithField(key, value)
	}
	
	entry.Error("Operation failed")
}

// LogEvent logs a domain event
func (l *Logger) LogEvent(eventType, aggregateID string, data map[string]interface{}) {
	entry := l.WithFields(logrus.Fields{
		"event_type":   eventType,
		"aggregate_id": aggregateID,
	})
	
	for key, value := range data {
		entry = entry.WithField(key, value)
	}
	
	entry.Info("Domain event published")
}

// LogDatabaseOperation logs a database operation
func (l *Logger) LogDatabaseOperation(operation, collection string, duration string, recordsAffected int) {
	l.WithFields(logrus.Fields{
		"db_operation":      operation,
		"db_collection":     collection,
		"duration":          duration,
		"records_affected":  recordsAffected,
	}).Debug("Database operation completed")
}

// LogKafkaOperation logs a Kafka operation
func (l *Logger) LogKafkaOperation(operation, topic string, partition int, offset int64, duration string) {
	l.WithFields(logrus.Fields{
		"kafka_operation": operation,
		"kafka_topic":     topic,
		"kafka_partition": partition,
		"kafka_offset":    offset,
		"duration":        duration,
	}).Debug("Kafka operation completed")
}