package handlers

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"

	"product-service/internal/database"
	"product-service/pkg/logger"
)

// HealthHandler handles health check requests
type HealthHandler struct {
	db     *database.MongoDB
	logger *logger.Logger
}

// NewHealthHandler creates a new health handler
func NewHealthHandler(db *database.MongoDB, logger *logger.Logger) *HealthHandler {
	return &HealthHandler{
		db:     db,
		logger: logger,
	}
}

// HealthResponse represents the health check response
type HealthResponse struct {
	Status    string            `json:"status"`
	Timestamp time.Time         `json:"timestamp"`
	Service   string            `json:"service"`
	Version   string            `json:"version"`
	Checks    map[string]string `json:"checks"`
}

// HealthCheck handles GET /health
func (h *HealthHandler) HealthCheck(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()

	response := HealthResponse{
		Status:    "healthy",
		Timestamp: time.Now(),
		Service:   "product-service",
		Version:   "1.0.0",
		Checks:    make(map[string]string),
	}

	// Check database connection
	if err := h.db.Ping(ctx); err != nil {
		h.logger.WithError(err).Error("Database health check failed")
		response.Status = "unhealthy"
		response.Checks["database"] = "unhealthy: " + err.Error()
		c.JSON(http.StatusServiceUnavailable, response)
		return
	}
	response.Checks["database"] = "healthy"

	c.JSON(http.StatusOK, response)
}

// ReadinessCheck handles GET /ready
func (h *HealthHandler) ReadinessCheck(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()

	response := HealthResponse{
		Status:    "ready",
		Timestamp: time.Now(),
		Service:   "product-service",
		Version:   "1.0.0",
		Checks:    make(map[string]string),
	}

	// Check database connection
	if err := h.db.Ping(ctx); err != nil {
		h.logger.WithError(err).Error("Database readiness check failed")
		response.Status = "not ready"
		response.Checks["database"] = "not ready: " + err.Error()
		c.JSON(http.StatusServiceUnavailable, response)
		return
	}
	response.Checks["database"] = "ready"

	c.JSON(http.StatusOK, response)
}

// LivenessCheck handles GET /live
func (h *HealthHandler) LivenessCheck(c *gin.Context) {
	response := HealthResponse{
		Status:    "alive",
		Timestamp: time.Now(),
		Service:   "product-service",
		Version:   "1.0.0",
		Checks:    map[string]string{"service": "alive"},
	}

	c.JSON(http.StatusOK, response)
}