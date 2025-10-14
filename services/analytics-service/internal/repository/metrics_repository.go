package repository

import (
	"context"
	"time"

	"github.com/platform/analytics-service/internal/database"
	"github.com/platform/analytics-service/internal/models"
	"github.com/sirupsen/logrus"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
)

type MetricsRepository struct {
	db     *database.MongoDB
	logger *logrus.Logger
}

func NewMetricsRepository(db *database.MongoDB, logger *logrus.Logger) *MetricsRepository {
	return &MetricsRepository{
		db:     db,
		logger: logger,
	}
}

// Calculate overview metrics
func (r *MetricsRepository) GetOverviewMetrics(ctx context.Context) (*models.AnalyticsOverview, error) {
	overview := &models.AnalyticsOverview{}

	// Get total users
	userCollection := r.db.Database.Collection("user_analytics")
	totalUsers, err := userCollection.CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, err
	}
	overview.TotalUsers = totalUsers

	// Get active users (users with activity in last 30 days)
	thirtyDaysAgo := time.Now().AddDate(0, 0, -30)
	activeUsers, err := userCollection.CountDocuments(ctx, bson.M{
		"last_login_date": bson.M{"$gte": thirtyDaysAgo},
	})
	if err != nil {
		return nil, err
	}
	overview.ActiveUsers = activeUsers

	// Get total orders
	orderCollection := r.db.Database.Collection("order_analytics")
	totalOrders, err := orderCollection.CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, err
	}
	overview.TotalOrders = totalOrders

	// Calculate total revenue and average order value
	pipeline := mongo.Pipeline{
		{{"$group", bson.D{
			{"_id", nil},
			{"total_revenue", bson.D{{"$sum", "$total_amount"}}},
			{"avg_order_value", bson.D{{"$avg", "$total_amount"}}},
		}}},
	}

	cursor, err := orderCollection.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	if cursor.Next(ctx) {
		var result struct {
			TotalRevenue    float64 `bson:"total_revenue"`
			AvgOrderValue   float64 `bson:"avg_order_value"`
		}
		if err := cursor.Decode(&result); err == nil {
			overview.TotalRevenue = result.TotalRevenue
			overview.AverageOrderValue = result.AvgOrderValue
		}
	}

	// Calculate conversion rate (orders / active users)
	if overview.ActiveUsers > 0 {
		overview.ConversionRate = float64(overview.TotalOrders) / float64(overview.ActiveUsers) * 100
	}

	// Get top products
	topProducts, err := r.getTopProductsSummary(ctx, 5)
	if err != nil {
		r.logger.WithError(err).Warn("Failed to get top products")
	} else {
		overview.TopProducts = topProducts
	}

	// Get recent orders
	recentOrders, err := r.getRecentOrdersSummary(ctx, 10)
	if err != nil {
		r.logger.WithError(err).Warn("Failed to get recent orders")
	} else {
		overview.RecentOrders = recentOrders
	}

	// Calculate growth metrics (compare with previous period)
	overview.RevenueGrowth, _ = r.calculateRevenueGrowth(ctx)
	overview.UserGrowth, _ = r.calculateUserGrowth(ctx)

	return overview, nil
}

func (r *MetricsRepository) getTopProductsSummary(ctx context.Context, limit int) ([]models.ProductSummary, error) {
	collection := r.db.Database.Collection("product_analytics")
	
	pipeline := mongo.Pipeline{
		{{"$sort", bson.D{{"revenue", -1}}}},
		{{"$limit", limit}},
		{{"$project", bson.D{
			{"product_id", 1},
			{"name", 1},
			{"order_count", 1},
			{"revenue", 1},
			{"view_count", 1},
		}}},
	}

	cursor, err := collection.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var products []models.ProductSummary
	if err := cursor.All(ctx, &products); err != nil {
		return nil, err
	}

	return products, nil
}

func (r *MetricsRepository) getRecentOrdersSummary(ctx context.Context, limit int) ([]models.OrderSummary, error) {
	collection := r.db.Database.Collection("order_analytics")
	
	pipeline := mongo.Pipeline{
		{{"$sort", bson.D{{"created_at", -1}}}},
		{{"$limit", limit}},
		{{"$project", bson.D{
			{"order_id", 1},
			{"user_id", 1},
			{"total_amount", 1},
			{"status", 1},
			{"created_at", 1},
		}}},
	}

	cursor, err := collection.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var orders []models.OrderSummary
	if err := cursor.All(ctx, &orders); err != nil {
		return nil, err
	}

	return orders, nil
}

func (r *MetricsRepository) calculateRevenueGrowth(ctx context.Context) (float64, error) {
	collection := r.db.Database.Collection("order_analytics")
	
	now := time.Now()
	currentMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	previousMonth := currentMonth.AddDate(0, -1, 0)

	// Current month revenue
	currentPipeline := mongo.Pipeline{
		{{"$match", bson.D{
			{"created_at", bson.D{{"$gte", currentMonth}}},
		}}},
		{{"$group", bson.D{
			{"_id", nil},
			{"total", bson.D{{"$sum", "$total_amount"}}},
		}}},
	}

	cursor, err := collection.Aggregate(ctx, currentPipeline)
	if err != nil {
		return 0, err
	}
	defer cursor.Close(ctx)

	var currentRevenue float64
	if cursor.Next(ctx) {
		var result struct {
			Total float64 `bson:"total"`
		}
		if err := cursor.Decode(&result); err == nil {
			currentRevenue = result.Total
		}
	}

	// Previous month revenue
	previousPipeline := mongo.Pipeline{
		{{"$match", bson.D{
			{"created_at", bson.D{
				{"$gte", previousMonth},
				{"$lt", currentMonth},
			}},
		}}},
		{{"$group", bson.D{
			{"_id", nil},
			{"total", bson.D{{"$sum", "$total_amount"}}},
		}}},
	}

	cursor, err = collection.Aggregate(ctx, previousPipeline)
	if err != nil {
		return 0, err
	}
	defer cursor.Close(ctx)

	var previousRevenue float64
	if cursor.Next(ctx) {
		var result struct {
			Total float64 `bson:"total"`
		}
		if err := cursor.Decode(&result); err == nil {
			previousRevenue = result.Total
		}
	}

	if previousRevenue == 0 {
		return 0, nil
	}

	growth := ((currentRevenue - previousRevenue) / previousRevenue) * 100
	return growth, nil
}

func (r *MetricsRepository) calculateUserGrowth(ctx context.Context) (float64, error) {
	collection := r.db.Database.Collection("user_analytics")
	
	now := time.Now()
	currentMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	previousMonth := currentMonth.AddDate(0, -1, 0)

	// Current month new users
	currentUsers, err := collection.CountDocuments(ctx, bson.M{
		"registration_date": bson.M{"$gte": currentMonth},
	})
	if err != nil {
		return 0, err
	}

	// Previous month new users
	previousUsers, err := collection.CountDocuments(ctx, bson.M{
		"registration_date": bson.M{
			"$gte": previousMonth,
			"$lt":  currentMonth,
		},
	})
	if err != nil {
		return 0, err
	}

	if previousUsers == 0 {
		return 0, nil
	}

	growth := (float64(currentUsers-previousUsers) / float64(previousUsers)) * 100
	return growth, nil
}

// Get revenue metrics by period
func (r *MetricsRepository) GetRevenueMetrics(ctx context.Context, period string, days int) ([]models.RevenueMetrics, error) {
	collection := r.db.Database.Collection("order_analytics")
	
	startDate := time.Now().AddDate(0, 0, -days)
	
	var groupBy string
	var dateFormat string
	
	switch period {
	case "daily":
		groupBy = "$dayOfYear"
		dateFormat = "%Y-%m-%d"
	case "weekly":
		groupBy = "$week"
		dateFormat = "%Y-W%U"
	case "monthly":
		groupBy = "$month"
		dateFormat = "%Y-%m"
	default:
		groupBy = "$dayOfYear"
		dateFormat = "%Y-%m-%d"
	}

	pipeline := mongo.Pipeline{
		{{"$match", bson.D{
			{"created_at", bson.D{{"$gte", startDate}}},
		}}},
		{{"$group", bson.D{
			{"_id", bson.D{
				{"period", bson.D{{groupBy, "$created_at"}}},
				{"date", bson.D{{"$dateToString", bson.D{
					{"format", dateFormat},
					{"date", "$created_at"},
				}}}},
			}},
			{"revenue", bson.D{{"$sum", "$total_amount"}}},
			{"order_count", bson.D{{"$sum", 1}}},
		}}},
		{{"$sort", bson.D{{"_id.period", 1}}}},
	}

	cursor, err := collection.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var metrics []models.RevenueMetrics
	var previousRevenue float64

	for cursor.Next(ctx) {
		var result struct {
			ID struct {
				Period int    `bson:"period"`
				Date   string `bson:"date"`
			} `bson:"_id"`
			Revenue    float64 `bson:"revenue"`
			OrderCount int     `bson:"order_count"`
		}

		if err := cursor.Decode(&result); err != nil {
			continue
		}

		growth := float64(0)
		if previousRevenue > 0 {
			growth = ((result.Revenue - previousRevenue) / previousRevenue) * 100
		}

		metrics = append(metrics, models.RevenueMetrics{
			Period:     result.ID.Date,
			Revenue:    result.Revenue,
			OrderCount: result.OrderCount,
			Growth:     growth,
		})

		previousRevenue = result.Revenue
	}

	return metrics, nil
}

// Get user metrics by period
func (r *MetricsRepository) GetUserMetrics(ctx context.Context, period string, days int) ([]models.UserMetrics, error) {
	collection := r.db.Database.Collection("user_analytics")
	
	startDate := time.Now().AddDate(0, 0, -days)
	
	var groupBy string
	var dateFormat string
	
	switch period {
	case "daily":
		groupBy = "$dayOfYear"
		dateFormat = "%Y-%m-%d"
	case "weekly":
		groupBy = "$week"
		dateFormat = "%Y-W%U"
	case "monthly":
		groupBy = "$month"
		dateFormat = "%Y-%m"
	default:
		groupBy = "$dayOfYear"
		dateFormat = "%Y-%m-%d"
	}

	pipeline := mongo.Pipeline{
		{{"$match", bson.D{
			{"registration_date", bson.D{{"$gte", startDate}}},
		}}},
		{{"$group", bson.D{
			{"_id", bson.D{
				{"period", bson.D{{groupBy, "$registration_date"}}},
				{"date", bson.D{{"$dateToString", bson.D{
					{"format", dateFormat},
					{"date", "$registration_date"},
				}}}},
			}},
			{"new_users", bson.D{{"$sum", 1}}},
		}}},
		{{"$sort", bson.D{{"_id.period", 1}}}},
	}

	cursor, err := collection.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var metrics []models.UserMetrics

	for cursor.Next(ctx) {
		var result struct {
			ID struct {
				Period int    `bson:"period"`
				Date   string `bson:"date"`
			} `bson:"_id"`
			NewUsers int `bson:"new_users"`
		}

		if err := cursor.Decode(&result); err != nil {
			continue
		}

		// Calculate active users and retention rate for this period
		// This is a simplified calculation - in production you'd want more sophisticated retention metrics
		activeUsers := result.NewUsers // Simplified for demo
		retentionRate := 85.0 // Placeholder - would calculate based on actual user activity

		metrics = append(metrics, models.UserMetrics{
			Period:        result.ID.Date,
			NewUsers:      result.NewUsers,
			ActiveUsers:   activeUsers,
			RetentionRate: retentionRate,
		})
	}

	return metrics, nil
}