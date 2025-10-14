package repository

import (
	"context"
	"time"

	"github.com/platform/analytics-service/internal/database"
	"github.com/platform/analytics-service/internal/models"
	"github.com/sirupsen/logrus"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type AnalyticsRepository struct {
	db     *database.MongoDB
	logger *logrus.Logger
}

func NewAnalyticsRepository(db *database.MongoDB, logger *logrus.Logger) *AnalyticsRepository {
	return &AnalyticsRepository{
		db:     db,
		logger: logger,
	}
}

// Event Logs
func (r *AnalyticsRepository) SaveEventLog(ctx context.Context, event *models.EventLog) error {
	collection := r.db.Database.Collection("event_logs")
	event.Timestamp = time.Now()
	
	_, err := collection.InsertOne(ctx, event)
	if err != nil {
		r.logger.WithError(err).Error("Failed to save event log")
		return err
	}
	
	return nil
}

func (r *AnalyticsRepository) GetEventLogs(ctx context.Context, eventType string, limit int, offset int) ([]*models.EventLog, error) {
	collection := r.db.Database.Collection("event_logs")
	
	filter := bson.M{}
	if eventType != "" {
		filter["event_type"] = eventType
	}
	
	opts := options.Find().
		SetSort(bson.D{{Key: "timestamp", Value: -1}}).
		SetLimit(int64(limit)).
		SetSkip(int64(offset))
	
	cursor, err := collection.Find(ctx, filter, opts)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)
	
	var events []*models.EventLog
	if err := cursor.All(ctx, &events); err != nil {
		return nil, err
	}
	
	return events, nil
}

// User Analytics
func (r *AnalyticsRepository) UpsertUserAnalytics(ctx context.Context, userAnalytics *models.UserAnalytics) error {
	collection := r.db.Database.Collection("user_analytics")
	userAnalytics.Timestamp = time.Now()
	
	filter := bson.M{"user_id": userAnalytics.UserID}
	update := bson.M{"$set": userAnalytics}
	opts := options.Update().SetUpsert(true)
	
	_, err := collection.UpdateOne(ctx, filter, update, opts)
	if err != nil {
		r.logger.WithError(err).Error("Failed to upsert user analytics")
		return err
	}
	
	return nil
}

func (r *AnalyticsRepository) GetUserAnalytics(ctx context.Context, userID string) (*models.UserAnalytics, error) {
	collection := r.db.Database.Collection("user_analytics")
	
	var userAnalytics models.UserAnalytics
	err := collection.FindOne(ctx, bson.M{"user_id": userID}).Decode(&userAnalytics)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, err
	}
	
	return &userAnalytics, nil
}

func (r *AnalyticsRepository) GetTopUsers(ctx context.Context, limit int) ([]*models.UserAnalytics, error) {
	collection := r.db.Database.Collection("user_analytics")
	
	opts := options.Find().
		SetSort(bson.D{{Key: "total_spent", Value: -1}}).
		SetLimit(int64(limit))
	
	cursor, err := collection.Find(ctx, bson.M{}, opts)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)
	
	var users []*models.UserAnalytics
	if err := cursor.All(ctx, &users); err != nil {
		return nil, err
	}
	
	return users, nil
}

// Product Analytics
func (r *AnalyticsRepository) UpsertProductAnalytics(ctx context.Context, productAnalytics *models.ProductAnalytics) error {
	collection := r.db.Database.Collection("product_analytics")
	productAnalytics.Timestamp = time.Now()
	
	filter := bson.M{"product_id": productAnalytics.ProductID}
	update := bson.M{"$set": productAnalytics}
	opts := options.Update().SetUpsert(true)
	
	_, err := collection.UpdateOne(ctx, filter, update, opts)
	if err != nil {
		r.logger.WithError(err).Error("Failed to upsert product analytics")
		return err
	}
	
	return nil
}

func (r *AnalyticsRepository) GetProductAnalytics(ctx context.Context, productID string) (*models.ProductAnalytics, error) {
	collection := r.db.Database.Collection("product_analytics")
	
	var productAnalytics models.ProductAnalytics
	err := collection.FindOne(ctx, bson.M{"product_id": productID}).Decode(&productAnalytics)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, err
	}
	
	return &productAnalytics, nil
}

func (r *AnalyticsRepository) GetTopProducts(ctx context.Context, sortBy string, limit int) ([]*models.ProductAnalytics, error) {
	collection := r.db.Database.Collection("product_analytics")
	
	sortField := "revenue"
	switch sortBy {
	case "orders":
		sortField = "order_count"
	case "views":
		sortField = "view_count"
	case "rating":
		sortField = "rating"
	}
	
	opts := options.Find().
		SetSort(bson.D{{Key: sortField, Value: -1}}).
		SetLimit(int64(limit))
	
	cursor, err := collection.Find(ctx, bson.M{}, opts)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)
	
	var products []*models.ProductAnalytics
	if err := cursor.All(ctx, &products); err != nil {
		return nil, err
	}
	
	return products, nil
}

// Order Analytics
func (r *AnalyticsRepository) SaveOrderAnalytics(ctx context.Context, orderAnalytics *models.OrderAnalytics) error {
	collection := r.db.Database.Collection("order_analytics")
	orderAnalytics.Timestamp = time.Now()
	
	_, err := collection.InsertOne(ctx, orderAnalytics)
	if err != nil {
		r.logger.WithError(err).Error("Failed to save order analytics")
		return err
	}
	
	return nil
}

func (r *AnalyticsRepository) GetOrderAnalytics(ctx context.Context, orderID string) (*models.OrderAnalytics, error) {
	collection := r.db.Database.Collection("order_analytics")
	
	var orderAnalytics models.OrderAnalytics
	err := collection.FindOne(ctx, bson.M{"order_id": orderID}).Decode(&orderAnalytics)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, err
	}
	
	return &orderAnalytics, nil
}

func (r *AnalyticsRepository) GetRecentOrders(ctx context.Context, limit int) ([]*models.OrderAnalytics, error) {
	collection := r.db.Database.Collection("order_analytics")
	
	opts := options.Find().
		SetSort(bson.D{{Key: "created_at", Value: -1}}).
		SetLimit(int64(limit))
	
	cursor, err := collection.Find(ctx, bson.M{}, opts)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)
	
	var orders []*models.OrderAnalytics
	if err := cursor.All(ctx, &orders); err != nil {
		return nil, err
	}
	
	return orders, nil
}

// Payment Analytics
func (r *AnalyticsRepository) SavePaymentAnalytics(ctx context.Context, paymentAnalytics *models.PaymentAnalytics) error {
	collection := r.db.Database.Collection("payment_analytics")
	paymentAnalytics.Timestamp = time.Now()
	
	_, err := collection.InsertOne(ctx, paymentAnalytics)
	if err != nil {
		r.logger.WithError(err).Error("Failed to save payment analytics")
		return err
	}
	
	return nil
}

// Aggregated Metrics
func (r *AnalyticsRepository) SaveAggregatedMetrics(ctx context.Context, metrics *models.AggregatedMetrics) error {
	collection := r.db.Database.Collection("aggregated_metrics")
	metrics.Timestamp = time.Now()
	
	filter := bson.M{
		"metric_type": metrics.MetricType,
		"period":      metrics.Period,
	}
	update := bson.M{"$set": metrics}
	opts := options.Update().SetUpsert(true)
	
	_, err := collection.UpdateOne(ctx, filter, update, opts)
	if err != nil {
		r.logger.WithError(err).Error("Failed to save aggregated metrics")
		return err
	}
	
	return nil
}

func (r *AnalyticsRepository) GetAggregatedMetrics(ctx context.Context, metricType, period string) (*models.AggregatedMetrics, error) {
	collection := r.db.Database.Collection("aggregated_metrics")
	
	filter := bson.M{
		"metric_type": metricType,
		"period":      period,
	}
	
	var metrics models.AggregatedMetrics
	err := collection.FindOne(ctx, filter).Decode(&metrics)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, err
	}
	
	return &metrics, nil
}