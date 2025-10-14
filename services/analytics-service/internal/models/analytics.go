package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// EventLog represents a raw event log entry
type EventLog struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	EventType string             `bson:"event_type" json:"event_type"`
	EventID   string             `bson:"event_id" json:"event_id"`
	Source    string             `bson:"source" json:"source"`
	Data      map[string]interface{} `bson:"data" json:"data"`
	Timestamp time.Time          `bson:"timestamp" json:"timestamp"`
	TraceID   string             `bson:"trace_id,omitempty" json:"trace_id,omitempty"`
}

// UserAnalytics represents user-related analytics data
type UserAnalytics struct {
	ID              primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	UserID          string             `bson:"user_id" json:"user_id"`
	Email           string             `bson:"email" json:"email"`
	RegistrationDate time.Time         `bson:"registration_date" json:"registration_date"`
	LastLoginDate   *time.Time         `bson:"last_login_date,omitempty" json:"last_login_date,omitempty"`
	TotalOrders     int                `bson:"total_orders" json:"total_orders"`
	TotalSpent      float64            `bson:"total_spent" json:"total_spent"`
	AverageOrderValue float64          `bson:"average_order_value" json:"average_order_value"`
	LastOrderDate   *time.Time         `bson:"last_order_date,omitempty" json:"last_order_date,omitempty"`
	Status          string             `bson:"status" json:"status"`
	Timestamp       time.Time          `bson:"timestamp" json:"timestamp"`
}

// ProductAnalytics represents product-related analytics data
type ProductAnalytics struct {
	ID            primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	ProductID     string             `bson:"product_id" json:"product_id"`
	Name          string             `bson:"name" json:"name"`
	Category      string             `bson:"category" json:"category"`
	Price         float64            `bson:"price" json:"price"`
	ViewCount     int                `bson:"view_count" json:"view_count"`
	OrderCount    int                `bson:"order_count" json:"order_count"`
	Revenue       float64            `bson:"revenue" json:"revenue"`
	StockLevel    int                `bson:"stock_level" json:"stock_level"`
	Rating        float64            `bson:"rating" json:"rating"`
	ReviewCount   int                `bson:"review_count" json:"review_count"`
	LastOrdered   *time.Time         `bson:"last_ordered,omitempty" json:"last_ordered,omitempty"`
	Timestamp     time.Time          `bson:"timestamp" json:"timestamp"`
}

// OrderAnalytics represents order-related analytics data
type OrderAnalytics struct {
	ID              primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	OrderID         string             `bson:"order_id" json:"order_id"`
	UserID          string             `bson:"user_id" json:"user_id"`
	Status          string             `bson:"status" json:"status"`
	TotalAmount     float64            `bson:"total_amount" json:"total_amount"`
	ItemCount       int                `bson:"item_count" json:"item_count"`
	PaymentMethod   string             `bson:"payment_method" json:"payment_method"`
	ShippingMethod  string             `bson:"shipping_method" json:"shipping_method"`
	ProcessingTime  int64              `bson:"processing_time" json:"processing_time"` // milliseconds
	CreatedAt       time.Time          `bson:"created_at" json:"created_at"`
	CompletedAt     *time.Time         `bson:"completed_at,omitempty" json:"completed_at,omitempty"`
	CancelledAt     *time.Time         `bson:"cancelled_at,omitempty" json:"cancelled_at,omitempty"`
	Timestamp       time.Time          `bson:"timestamp" json:"timestamp"`
}

// PaymentAnalytics represents payment-related analytics data
type PaymentAnalytics struct {
	ID            primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	PaymentID     string             `bson:"payment_id" json:"payment_id"`
	OrderID       string             `bson:"order_id" json:"order_id"`
	UserID        string             `bson:"user_id" json:"user_id"`
	Amount        float64            `bson:"amount" json:"amount"`
	Currency      string             `bson:"currency" json:"currency"`
	Method        string             `bson:"method" json:"method"`
	Status        string             `bson:"status" json:"status"`
	ProcessingTime int64             `bson:"processing_time" json:"processing_time"` // milliseconds
	CreatedAt     time.Time          `bson:"created_at" json:"created_at"`
	CompletedAt   *time.Time         `bson:"completed_at,omitempty" json:"completed_at,omitempty"`
	FailedAt      *time.Time         `bson:"failed_at,omitempty" json:"failed_at,omitempty"`
	Timestamp     time.Time          `bson:"timestamp" json:"timestamp"`
}

// AggregatedMetrics represents pre-calculated metrics for faster queries
type AggregatedMetrics struct {
	ID         primitive.ObjectID     `bson:"_id,omitempty" json:"id"`
	MetricType string                 `bson:"metric_type" json:"metric_type"` // daily, hourly, monthly
	Period     string                 `bson:"period" json:"period"`           // 2024-01-01, 2024-01-01-14, etc.
	Data       map[string]interface{} `bson:"data" json:"data"`
	Timestamp  time.Time              `bson:"timestamp" json:"timestamp"`
}

// AnalyticsOverview represents a summary of key metrics
type AnalyticsOverview struct {
	TotalUsers       int64   `json:"total_users"`
	ActiveUsers      int64   `json:"active_users"`
	TotalOrders      int64   `json:"total_orders"`
	TotalRevenue     float64 `json:"total_revenue"`
	AverageOrderValue float64 `json:"average_order_value"`
	ConversionRate   float64 `json:"conversion_rate"`
	TopProducts      []ProductSummary `json:"top_products"`
	RecentOrders     []OrderSummary   `json:"recent_orders"`
	RevenueGrowth    float64 `json:"revenue_growth"`
	UserGrowth       float64 `json:"user_growth"`
}

// ProductSummary represents a summary of product metrics
type ProductSummary struct {
	ProductID   string  `json:"product_id"`
	Name        string  `json:"name"`
	OrderCount  int     `json:"order_count"`
	Revenue     float64 `json:"revenue"`
	ViewCount   int     `json:"view_count"`
}

// OrderSummary represents a summary of order metrics
type OrderSummary struct {
	OrderID     string    `json:"order_id"`
	UserID      string    `json:"user_id"`
	TotalAmount float64   `json:"total_amount"`
	Status      string    `json:"status"`
	CreatedAt   time.Time `json:"created_at"`
}

// RevenueMetrics represents revenue analytics
type RevenueMetrics struct {
	Period      string  `json:"period"`
	Revenue     float64 `json:"revenue"`
	OrderCount  int     `json:"order_count"`
	Growth      float64 `json:"growth"`
}

// UserMetrics represents user analytics
type UserMetrics struct {
	Period        string `json:"period"`
	NewUsers      int    `json:"new_users"`
	ActiveUsers   int    `json:"active_users"`
	RetentionRate float64 `json:"retention_rate"`
}