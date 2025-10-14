package services

import (
	"context"

	"github.com/platform/analytics-service/internal/models"
	"github.com/platform/analytics-service/internal/repository"
	"github.com/sirupsen/logrus"
)

type AnalyticsService struct {
	analyticsRepo *repository.AnalyticsRepository
	metricsRepo   *repository.MetricsRepository
	logger        *logrus.Logger
}

func NewAnalyticsService(analyticsRepo *repository.AnalyticsRepository, metricsRepo *repository.MetricsRepository, logger *logrus.Logger) *AnalyticsService {
	return &AnalyticsService{
		analyticsRepo: analyticsRepo,
		metricsRepo:   metricsRepo,
		logger:        logger,
	}
}

// Event Logs
func (s *AnalyticsService) SaveEventLog(ctx context.Context, event *models.EventLog) error {
	return s.analyticsRepo.SaveEventLog(ctx, event)
}

func (s *AnalyticsService) GetEventLogs(ctx context.Context, eventType string, limit, offset int) ([]*models.EventLog, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 1000 {
		limit = 1000
	}
	
	return s.analyticsRepo.GetEventLogs(ctx, eventType, limit, offset)
}

// User Analytics
func (s *AnalyticsService) UpsertUserAnalytics(ctx context.Context, userAnalytics *models.UserAnalytics) error {
	return s.analyticsRepo.UpsertUserAnalytics(ctx, userAnalytics)
}

func (s *AnalyticsService) GetUserAnalytics(ctx context.Context, userID string) (*models.UserAnalytics, error) {
	return s.analyticsRepo.GetUserAnalytics(ctx, userID)
}

func (s *AnalyticsService) GetTopUsers(ctx context.Context, limit int) ([]*models.UserAnalytics, error) {
	if limit <= 0 {
		limit = 10
	}
	if limit > 100 {
		limit = 100
	}
	
	return s.analyticsRepo.GetTopUsers(ctx, limit)
}

// Product Analytics
func (s *AnalyticsService) UpsertProductAnalytics(ctx context.Context, productAnalytics *models.ProductAnalytics) error {
	return s.analyticsRepo.UpsertProductAnalytics(ctx, productAnalytics)
}

func (s *AnalyticsService) GetProductAnalytics(ctx context.Context, productID string) (*models.ProductAnalytics, error) {
	return s.analyticsRepo.GetProductAnalytics(ctx, productID)
}

func (s *AnalyticsService) GetTopProducts(ctx context.Context, sortBy string, limit int) ([]*models.ProductAnalytics, error) {
	if limit <= 0 {
		limit = 10
	}
	if limit > 100 {
		limit = 100
	}
	
	validSortBy := map[string]bool{
		"revenue": true,
		"orders":  true,
		"views":   true,
		"rating":  true,
	}
	
	if !validSortBy[sortBy] {
		sortBy = "revenue"
	}
	
	return s.analyticsRepo.GetTopProducts(ctx, sortBy, limit)
}

// Order Analytics
func (s *AnalyticsService) SaveOrderAnalytics(ctx context.Context, orderAnalytics *models.OrderAnalytics) error {
	return s.analyticsRepo.SaveOrderAnalytics(ctx, orderAnalytics)
}

func (s *AnalyticsService) GetOrderAnalytics(ctx context.Context, orderID string) (*models.OrderAnalytics, error) {
	return s.analyticsRepo.GetOrderAnalytics(ctx, orderID)
}

func (s *AnalyticsService) GetRecentOrders(ctx context.Context, limit int) ([]*models.OrderAnalytics, error) {
	if limit <= 0 {
		limit = 10
	}
	if limit > 100 {
		limit = 100
	}
	
	return s.analyticsRepo.GetRecentOrders(ctx, limit)
}

// Payment Analytics
func (s *AnalyticsService) SavePaymentAnalytics(ctx context.Context, paymentAnalytics *models.PaymentAnalytics) error {
	return s.analyticsRepo.SavePaymentAnalytics(ctx, paymentAnalytics)
}

// Overview and Metrics
func (s *AnalyticsService) GetOverview(ctx context.Context) (*models.AnalyticsOverview, error) {
	return s.metricsRepo.GetOverviewMetrics(ctx)
}

func (s *AnalyticsService) GetRevenueMetrics(ctx context.Context, period string, days int) ([]models.RevenueMetrics, error) {
	if days <= 0 {
		days = 30
	}
	if days > 365 {
		days = 365
	}
	
	validPeriods := map[string]bool{
		"daily":   true,
		"weekly":  true,
		"monthly": true,
	}
	
	if !validPeriods[period] {
		period = "daily"
	}
	
	return s.metricsRepo.GetRevenueMetrics(ctx, period, days)
}

func (s *AnalyticsService) GetUserMetrics(ctx context.Context, period string, days int) ([]models.UserMetrics, error) {
	if days <= 0 {
		days = 30
	}
	if days > 365 {
		days = 365
	}
	
	validPeriods := map[string]bool{
		"daily":   true,
		"weekly":  true,
		"monthly": true,
	}
	
	if !validPeriods[period] {
		period = "daily"
	}
	
	return s.metricsRepo.GetUserMetrics(ctx, period, days)
}

// Aggregated Metrics
func (s *AnalyticsService) SaveAggregatedMetrics(ctx context.Context, metrics *models.AggregatedMetrics) error {
	return s.analyticsRepo.SaveAggregatedMetrics(ctx, metrics)
}

func (s *AnalyticsService) GetAggregatedMetrics(ctx context.Context, metricType, period string) (*models.AggregatedMetrics, error) {
	return s.analyticsRepo.GetAggregatedMetrics(ctx, metricType, period)
}