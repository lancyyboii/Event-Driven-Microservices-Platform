package handlers

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/platform/analytics-service/internal/models"
	"github.com/platform/analytics-service/internal/services"
	"github.com/sirupsen/logrus"
)

type AnalyticsHandler struct {
	analyticsService   *services.AnalyticsService
	aggregationService *services.AggregationService
	logger             *logrus.Logger
}

func NewAnalyticsHandler(analyticsService *services.AnalyticsService, aggregationService *services.AggregationService, logger *logrus.Logger) *AnalyticsHandler {
	return &AnalyticsHandler{
		analyticsService:   analyticsService,
		aggregationService: aggregationService,
		logger:             logger,
	}
}

// GetOverview returns general analytics overview
func (h *AnalyticsHandler) GetOverview(c *gin.Context) {
	overview, err := h.analyticsService.GetOverview(c.Request.Context())
	if err != nil {
		h.logger.WithError(err).Error("Failed to get analytics overview")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get overview"})
		return
	}

	c.JSON(http.StatusOK, overview)
}

// GetEventLogs returns recent event logs with pagination
func (h *AnalyticsHandler) GetEventLogs(c *gin.Context) {
	limit := 50
	skip := 0

	if l := c.Query("limit"); l != "" {
		if parsed, err := strconv.Atoi(l); err == nil && parsed > 0 {
			limit = parsed
		}
	}

	if s := c.Query("skip"); s != "" {
		if parsed, err := strconv.Atoi(s); err == nil && parsed >= 0 {
			skip = parsed
		}
	}

	// Optional filters
	service := c.Query("service")
	eventType := c.Query("event_type")
	userId := c.Query("user_id")

	logs, err := h.analyticsService.GetRecentEventLogs(c.Request.Context(), limit, skip)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get event logs")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get event logs"})
		return
	}

	// Apply filters if provided
	if service != "" || eventType != "" || userId != "" {
		filteredLogs := make([]*models.EventLog, 0)
		for _, log := range logs {
			if service != "" && log.Service != service {
				continue
			}
			if eventType != "" && log.EventType != eventType {
				continue
			}
			if userId != "" && log.UserID != userId {
				continue
			}
			filteredLogs = append(filteredLogs, log)
		}
		logs = filteredLogs
	}

	c.JSON(http.StatusOK, gin.H{
		"logs":  logs,
		"count": len(logs),
		"limit": limit,
		"skip":  skip,
	})
}

// GetUserAnalytics returns analytics for a specific user
func (h *AnalyticsHandler) GetUserAnalytics(c *gin.Context) {
	userId := c.Param("userId")
	if userId == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "User ID is required"})
		return
	}

	analytics, err := h.analyticsService.GetUserAnalytics(c.Request.Context(), userId)
	if err != nil {
		h.logger.WithError(err).WithField("userId", userId).Error("Failed to get user analytics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get user analytics"})
		return
	}

	if analytics == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "User analytics not found"})
		return
	}

	c.JSON(http.StatusOK, analytics)
}

// GetProductAnalytics returns analytics for a specific product
func (h *AnalyticsHandler) GetProductAnalytics(c *gin.Context) {
	productId := c.Param("productId")
	if productId == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Product ID is required"})
		return
	}

	analytics, err := h.analyticsService.GetProductAnalytics(c.Request.Context(), productId)
	if err != nil {
		h.logger.WithError(err).WithField("productId", productId).Error("Failed to get product analytics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get product analytics"})
		return
	}

	if analytics == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Product analytics not found"})
		return
	}

	c.JSON(http.StatusOK, analytics)
}

// GetOrderAnalytics returns analytics for a specific order
func (h *AnalyticsHandler) GetOrderAnalytics(c *gin.Context) {
	orderId := c.Param("orderId")
	if orderId == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Order ID is required"})
		return
	}

	analytics, err := h.analyticsService.GetOrderAnalytics(c.Request.Context(), orderId)
	if err != nil {
		h.logger.WithError(err).WithField("orderId", orderId).Error("Failed to get order analytics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get order analytics"})
		return
	}

	if analytics == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Order analytics not found"})
		return
	}

	c.JSON(http.StatusOK, analytics)
}

// GetRevenueMetrics returns revenue metrics for a specified period
func (h *AnalyticsHandler) GetRevenueMetrics(c *gin.Context) {
	period := c.DefaultQuery("period", "daily")
	daysStr := c.DefaultQuery("days", "30")

	days, err := strconv.Atoi(daysStr)
	if err != nil || days <= 0 {
		days = 30
	}

	metrics, err := h.analyticsService.GetRevenueMetrics(c.Request.Context(), period, days)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get revenue metrics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get revenue metrics"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"metrics": metrics,
		"period":  period,
		"days":    days,
	})
}

// GetUserMetrics returns user metrics for a specified period
func (h *AnalyticsHandler) GetUserMetrics(c *gin.Context) {
	period := c.DefaultQuery("period", "daily")
	daysStr := c.DefaultQuery("days", "30")

	days, err := strconv.Atoi(daysStr)
	if err != nil || days <= 0 {
		days = 30
	}

	metrics, err := h.analyticsService.GetUserMetrics(c.Request.Context(), period, days)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get user metrics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get user metrics"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"metrics": metrics,
		"period":  period,
		"days":    days,
	})
}

// GetTopProducts returns top performing products
func (h *AnalyticsHandler) GetTopProducts(c *gin.Context) {
	limitStr := c.DefaultQuery("limit", "10")
	limit, err := strconv.Atoi(limitStr)
	if err != nil || limit <= 0 {
		limit = 10
	}

	products, err := h.analyticsService.GetTopProducts(c.Request.Context(), limit)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get top products")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get top products"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"products": products,
		"limit":    limit,
	})
}

// GetRecentOrders returns recent orders
func (h *AnalyticsHandler) GetRecentOrders(c *gin.Context) {
	limitStr := c.DefaultQuery("limit", "20")
	limit, err := strconv.Atoi(limitStr)
	if err != nil || limit <= 0 {
		limit = 20
	}

	orders, err := h.analyticsService.GetRecentOrders(c.Request.Context(), limit)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get recent orders")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get recent orders"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"orders": orders,
		"limit":  limit,
	})
}

// RefreshMetrics manually triggers metric recalculation
func (h *AnalyticsHandler) RefreshMetrics(c *gin.Context) {
	metricType := c.DefaultQuery("type", "daily")

	err := h.aggregationService.RefreshMetrics(c.Request.Context(), metricType)
	if err != nil {
		h.logger.WithError(err).WithField("metricType", metricType).Error("Failed to refresh metrics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to refresh metrics"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Metrics refresh triggered",
		"type":    metricType,
		"time":    time.Now(),
	})
}

// GetCachedMetrics returns pre-calculated metrics
func (h *AnalyticsHandler) GetCachedMetrics(c *gin.Context) {
	metricType := c.Query("type")
	period := c.Query("period")

	if metricType == "" || period == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Both type and period parameters are required"})
		return
	}

	metrics, err := h.aggregationService.GetCachedMetrics(c.Request.Context(), metricType, period)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get cached metrics")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get cached metrics"})
		return
	}

	if metrics == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Cached metrics not found"})
		return
	}

	c.JSON(http.StatusOK, metrics)
}

// GetHealthStatus returns service health status
func (h *AnalyticsHandler) GetHealthStatus(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":    "healthy",
		"service":   "analytics-service",
		"timestamp": time.Now(),
		"version":   "1.0.0",
	})
}