package middleware

import (
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	httpRequestsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "analytics_http_requests_total",
			Help: "Total number of HTTP requests",
		},
		[]string{"method", "path", "status"},
	)

	httpRequestDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Name:    "analytics_http_request_duration_seconds",
			Help:    "Duration of HTTP requests in seconds",
			Buckets: prometheus.DefBuckets,
		},
		[]string{"method", "path", "status"},
	)

	activeConnections = promauto.NewGauge(
		prometheus.GaugeOpts{
			Name: "analytics_active_connections",
			Help: "Number of active connections",
		},
	)

	eventsProcessedTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "analytics_events_processed_total",
			Help: "Total number of events processed",
		},
		[]string{"event_type", "service"},
	)

	kafkaMessagesConsumed = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "analytics_kafka_messages_consumed_total",
			Help: "Total number of Kafka messages consumed",
		},
		[]string{"topic", "partition"},
	)

	databaseOperations = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "analytics_database_operations_total",
			Help: "Total number of database operations",
		},
		[]string{"operation", "collection", "status"},
	)
)

func MetricsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		activeConnections.Inc()

		c.Next()

		duration := time.Since(start).Seconds()
		status := strconv.Itoa(c.Writer.Status())
		method := c.Request.Method
		path := c.FullPath()

		// If path is empty (404), use the request URI
		if path == "" {
			path = c.Request.URL.Path
		}

		httpRequestsTotal.WithLabelValues(method, path, status).Inc()
		httpRequestDuration.WithLabelValues(method, path, status).Observe(duration)
		activeConnections.Dec()
	}
}

// Custom metrics functions for business logic
func RecordEventProcessed(eventType, service string) {
	eventsProcessedTotal.WithLabelValues(eventType, service).Inc()
}

func RecordKafkaMessage(topic, partition string) {
	kafkaMessagesConsumed.WithLabelValues(topic, partition).Inc()
}

func RecordDatabaseOperation(operation, collection, status string) {
	databaseOperations.WithLabelValues(operation, collection, status).Inc()
}