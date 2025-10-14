package middleware

import (
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"product-service/pkg/logger"
)

// LoggingMiddleware handles request logging
type LoggingMiddleware struct {
	logger *logger.Logger
}

// NewLoggingMiddleware creates a new logging middleware
func NewLoggingMiddleware(logger *logger.Logger) *LoggingMiddleware {
	return &LoggingMiddleware{
		logger: logger,
	}
}

// RequestID middleware adds request ID to context
func (l *LoggingMiddleware) RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		requestID := c.GetHeader("X-Request-ID")
		if requestID == "" {
			requestID = uuid.New().String()
		}

		c.Set("request_id", requestID)
		c.Header("X-Request-ID", requestID)
		c.Next()
	}
}

// RequestLogger middleware logs HTTP requests
func (l *LoggingMiddleware) RequestLogger() gin.HandlerFunc {
	return gin.LoggerWithFormatter(func(param gin.LogFormatterParams) string {
		requestID := ""
		if param.Keys != nil {
			if id, exists := param.Keys["request_id"]; exists {
				if idStr, ok := id.(string); ok {
					requestID = idStr
				}
			}
		}

		userID := ""
		if param.Keys != nil {
			if id, exists := param.Keys["user_id"]; exists {
				if idStr, ok := id.(string); ok {
					userID = idStr
				}
			}
		}

		logEntry := l.logger.WithRequestID(requestID).
			WithField("method", param.Method).
			WithField("path", param.Path).
			WithField("status", param.StatusCode).
			WithField("latency", param.Latency).
			WithField("client_ip", param.ClientIP).
			WithField("user_agent", param.Request.UserAgent()).
			WithField("response_size", param.BodySize)

		if userID != "" {
			logEntry = logEntry.WithField("user_id", userID)
		}

		if param.ErrorMessage != "" {
			logEntry = logEntry.WithField("error", param.ErrorMessage)
		}

		// Log based on status code
		if param.StatusCode >= 500 {
			logEntry.Error("HTTP request completed with server error")
		} else if param.StatusCode >= 400 {
			logEntry.Warn("HTTP request completed with client error")
		} else {
			logEntry.Info("HTTP request completed successfully")
		}

		return ""
	})
}

// Recovery middleware with logging
func (l *LoggingMiddleware) Recovery() gin.HandlerFunc {
	return gin.CustomRecovery(func(c *gin.Context, recovered interface{}) {
		requestID := c.GetString("request_id")
		userID := c.GetString("user_id")

		logEntry := l.logger.WithRequestID(requestID).
			WithField("method", c.Request.Method).
			WithField("path", c.Request.URL.Path).
			WithField("client_ip", c.ClientIP()).
			WithField("user_agent", c.Request.UserAgent()).
			WithField("panic", recovered)

		if userID != "" {
			logEntry = logEntry.WithField("user_id", userID)
		}

		logEntry.Error("Panic recovered in HTTP handler")

		c.JSON(500, gin.H{
			"error":      "internal_server_error",
			"message":    "Internal server error",
			"request_id": requestID,
		})
	})
}

// CORS middleware
func (l *LoggingMiddleware) CORS() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Origin, Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, X-Request-ID")
		c.Header("Access-Control-Expose-Headers", "Content-Length, X-Request-ID")
		c.Header("Access-Control-Allow-Credentials", "true")

		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}

		c.Next()
	}
}