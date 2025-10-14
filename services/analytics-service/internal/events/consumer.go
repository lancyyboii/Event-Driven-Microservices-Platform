package events

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/platform/analytics-service/internal/config"
	"github.com/platform/analytics-service/internal/models"
	"github.com/platform/analytics-service/internal/services"
	"github.com/segmentio/kafka-go"
	"github.com/sirupsen/logrus"
)

type Consumer struct {
	config           *config.Config
	analyticsService *services.AnalyticsService
	logger           *logrus.Logger
	readers          []*kafka.Reader
}

func NewConsumer(cfg *config.Config, analyticsService *services.AnalyticsService, logger *logrus.Logger) *Consumer {
	return &Consumer{
		config:           cfg,
		analyticsService: analyticsService,
		logger:           logger,
		readers:          make([]*kafka.Reader, 0),
	}
}

func (c *Consumer) Start(ctx context.Context) error {
	c.logger.Info("Starting Kafka event consumer")

	// Create readers for each topic
	for _, topic := range c.config.KafkaTopics {
		reader := kafka.NewReader(kafka.ReaderConfig{
			Brokers:     c.config.KafkaBrokers,
			Topic:       topic,
			GroupID:     c.config.ConsumerGroup,
			MinBytes:    10e3, // 10KB
			MaxBytes:    10e6, // 10MB
			MaxWait:     1 * time.Second,
			StartOffset: kafka.LastOffset,
		})

		c.readers = append(c.readers, reader)

		// Start consuming from this topic in a separate goroutine
		go c.consumeTopic(ctx, reader, topic)
	}

	// Wait for context cancellation
	<-ctx.Done()

	// Close all readers
	for _, reader := range c.readers {
		if err := reader.Close(); err != nil {
			c.logger.WithError(err).Error("Failed to close Kafka reader")
		}
	}

	c.logger.Info("Kafka event consumer stopped")
	return nil
}

func (c *Consumer) consumeTopic(ctx context.Context, reader *kafka.Reader, topic string) {
	c.logger.WithField("topic", topic).Info("Starting to consume from topic")

	for {
		select {
		case <-ctx.Done():
			return
		default:
			message, err := reader.ReadMessage(ctx)
			if err != nil {
				c.logger.WithError(err).WithField("topic", topic).Error("Failed to read message")
				continue
			}

			if err := c.processMessage(ctx, topic, message); err != nil {
				c.logger.WithError(err).
					WithField("topic", topic).
					WithField("offset", message.Offset).
					Error("Failed to process message")
			}
		}
	}
}

func (c *Consumer) processMessage(ctx context.Context, topic string, message kafka.Message) error {
	// Log the raw event
	eventLog := &models.EventLog{
		EventType: topic,
		EventID:   string(message.Key),
		Source:    topic,
		Data:      make(map[string]interface{}),
		Timestamp: time.Now(),
	}

	// Parse message data
	if err := json.Unmarshal(message.Value, &eventLog.Data); err != nil {
		c.logger.WithError(err).Warn("Failed to parse message data")
		eventLog.Data = map[string]interface{}{
			"raw_data": string(message.Value),
		}
	}

	// Save event log
	if err := c.analyticsService.SaveEventLog(ctx, eventLog); err != nil {
		c.logger.WithError(err).Error("Failed to save event log")
	}

	// Process specific event types
	switch topic {
	case "user-events":
		return c.processUserEvent(ctx, eventLog.Data)
	case "product-events":
		return c.processProductEvent(ctx, eventLog.Data)
	case "order-events":
		return c.processOrderEvent(ctx, eventLog.Data)
	case "payment-events":
		return c.processPaymentEvent(ctx, eventLog.Data)
	case "notification-events":
		return c.processNotificationEvent(ctx, eventLog.Data)
	default:
		c.logger.WithField("topic", topic).Warn("Unknown event topic")
	}

	return nil
}

func (c *Consumer) processUserEvent(ctx context.Context, data map[string]interface{}) error {
	eventType, ok := data["event_type"].(string)
	if !ok {
		return fmt.Errorf("missing event_type in user event")
	}

	switch eventType {
	case "user_registered":
		return c.handleUserRegistered(ctx, data)
	case "user_login":
		return c.handleUserLogin(ctx, data)
	case "user_updated":
		return c.handleUserUpdated(ctx, data)
	}

	return nil
}

func (c *Consumer) handleUserRegistered(ctx context.Context, data map[string]interface{}) error {
	userID, ok := data["user_id"].(string)
	if !ok {
		return fmt.Errorf("missing user_id in user_registered event")
	}

	email, _ := data["email"].(string)
	
	userAnalytics := &models.UserAnalytics{
		UserID:           userID,
		Email:            email,
		RegistrationDate: time.Now(),
		TotalOrders:      0,
		TotalSpent:       0,
		AverageOrderValue: 0,
		Status:           "active",
	}

	return c.analyticsService.UpsertUserAnalytics(ctx, userAnalytics)
}

func (c *Consumer) handleUserLogin(ctx context.Context, data map[string]interface{}) error {
	userID, ok := data["user_id"].(string)
	if !ok {
		return fmt.Errorf("missing user_id in user_login event")
	}

	// Update last login date
	userAnalytics, err := c.analyticsService.GetUserAnalytics(ctx, userID)
	if err != nil {
		return err
	}

	if userAnalytics != nil {
		now := time.Now()
		userAnalytics.LastLoginDate = &now
		return c.analyticsService.UpsertUserAnalytics(ctx, userAnalytics)
	}

	return nil
}

func (c *Consumer) handleUserUpdated(ctx context.Context, data map[string]interface{}) error {
	// Handle user profile updates
	return nil
}

func (c *Consumer) processProductEvent(ctx context.Context, data map[string]interface{}) error {
	eventType, ok := data["event_type"].(string)
	if !ok {
		return fmt.Errorf("missing event_type in product event")
	}

	switch eventType {
	case "product_created":
		return c.handleProductCreated(ctx, data)
	case "product_viewed":
		return c.handleProductViewed(ctx, data)
	case "product_updated":
		return c.handleProductUpdated(ctx, data)
	}

	return nil
}

func (c *Consumer) handleProductCreated(ctx context.Context, data map[string]interface{}) error {
	productID, ok := data["product_id"].(string)
	if !ok {
		return fmt.Errorf("missing product_id in product_created event")
	}

	name, _ := data["name"].(string)
	category, _ := data["category"].(string)
	price, _ := data["price"].(float64)

	productAnalytics := &models.ProductAnalytics{
		ProductID:   productID,
		Name:        name,
		Category:    category,
		Price:       price,
		ViewCount:   0,
		OrderCount:  0,
		Revenue:     0,
		StockLevel:  0,
		Rating:      0,
		ReviewCount: 0,
	}

	return c.analyticsService.UpsertProductAnalytics(ctx, productAnalytics)
}

func (c *Consumer) handleProductViewed(ctx context.Context, data map[string]interface{}) error {
	productID, ok := data["product_id"].(string)
	if !ok {
		return fmt.Errorf("missing product_id in product_viewed event")
	}

	// Increment view count
	productAnalytics, err := c.analyticsService.GetProductAnalytics(ctx, productID)
	if err != nil {
		return err
	}

	if productAnalytics != nil {
		productAnalytics.ViewCount++
		return c.analyticsService.UpsertProductAnalytics(ctx, productAnalytics)
	}

	return nil
}

func (c *Consumer) handleProductUpdated(ctx context.Context, data map[string]interface{}) error {
	// Handle product updates
	return nil
}

func (c *Consumer) processOrderEvent(ctx context.Context, data map[string]interface{}) error {
	eventType, ok := data["event_type"].(string)
	if !ok {
		return fmt.Errorf("missing event_type in order event")
	}

	switch eventType {
	case "order_created":
		return c.handleOrderCreated(ctx, data)
	case "order_completed":
		return c.handleOrderCompleted(ctx, data)
	case "order_cancelled":
		return c.handleOrderCancelled(ctx, data)
	}

	return nil
}

func (c *Consumer) handleOrderCreated(ctx context.Context, data map[string]interface{}) error {
	orderID, ok := data["order_id"].(string)
	if !ok {
		return fmt.Errorf("missing order_id in order_created event")
	}

	userID, _ := data["user_id"].(string)
	totalAmount, _ := data["total_amount"].(float64)
	itemCount, _ := data["item_count"].(float64)
	paymentMethod, _ := data["payment_method"].(string)

	orderAnalytics := &models.OrderAnalytics{
		OrderID:        orderID,
		UserID:         userID,
		Status:         "created",
		TotalAmount:    totalAmount,
		ItemCount:      int(itemCount),
		PaymentMethod:  paymentMethod,
		ProcessingTime: 0,
		CreatedAt:      time.Now(),
	}

	return c.analyticsService.SaveOrderAnalytics(ctx, orderAnalytics)
}

func (c *Consumer) handleOrderCompleted(ctx context.Context, data map[string]interface{}) error {
	orderID, ok := data["order_id"].(string)
	if !ok {
		return fmt.Errorf("missing order_id in order_completed event")
	}

	// Update order status and completion time
	orderAnalytics, err := c.analyticsService.GetOrderAnalytics(ctx, orderID)
	if err != nil {
		return err
	}

	if orderAnalytics != nil {
		now := time.Now()
		orderAnalytics.Status = "completed"
		orderAnalytics.CompletedAt = &now
		orderAnalytics.ProcessingTime = now.Sub(orderAnalytics.CreatedAt).Milliseconds()

		// Update user analytics
		if err := c.updateUserOrderStats(ctx, orderAnalytics.UserID, orderAnalytics.TotalAmount); err != nil {
			c.logger.WithError(err).Error("Failed to update user order stats")
		}

		return c.analyticsService.SaveOrderAnalytics(ctx, orderAnalytics)
	}

	return nil
}

func (c *Consumer) handleOrderCancelled(ctx context.Context, data map[string]interface{}) error {
	orderID, ok := data["order_id"].(string)
	if !ok {
		return fmt.Errorf("missing order_id in order_cancelled event")
	}

	// Update order status
	orderAnalytics, err := c.analyticsService.GetOrderAnalytics(ctx, orderID)
	if err != nil {
		return err
	}

	if orderAnalytics != nil {
		now := time.Now()
		orderAnalytics.Status = "cancelled"
		orderAnalytics.CancelledAt = &now
		return c.analyticsService.SaveOrderAnalytics(ctx, orderAnalytics)
	}

	return nil
}

func (c *Consumer) updateUserOrderStats(ctx context.Context, userID string, orderAmount float64) error {
	userAnalytics, err := c.analyticsService.GetUserAnalytics(ctx, userID)
	if err != nil {
		return err
	}

	if userAnalytics != nil {
		userAnalytics.TotalOrders++
		userAnalytics.TotalSpent += orderAmount
		userAnalytics.AverageOrderValue = userAnalytics.TotalSpent / float64(userAnalytics.TotalOrders)
		now := time.Now()
		userAnalytics.LastOrderDate = &now

		return c.analyticsService.UpsertUserAnalytics(ctx, userAnalytics)
	}

	return nil
}

func (c *Consumer) processPaymentEvent(ctx context.Context, data map[string]interface{}) error {
	eventType, ok := data["event_type"].(string)
	if !ok {
		return fmt.Errorf("missing event_type in payment event")
	}

	switch eventType {
	case "payment_created":
		return c.handlePaymentCreated(ctx, data)
	case "payment_completed":
		return c.handlePaymentCompleted(ctx, data)
	case "payment_failed":
		return c.handlePaymentFailed(ctx, data)
	}

	return nil
}

func (c *Consumer) handlePaymentCreated(ctx context.Context, data map[string]interface{}) error {
	paymentID, ok := data["payment_id"].(string)
	if !ok {
		return fmt.Errorf("missing payment_id in payment_created event")
	}

	orderID, _ := data["order_id"].(string)
	userID, _ := data["user_id"].(string)
	amount, _ := data["amount"].(float64)
	currency, _ := data["currency"].(string)
	method, _ := data["method"].(string)

	paymentAnalytics := &models.PaymentAnalytics{
		PaymentID:      paymentID,
		OrderID:        orderID,
		UserID:         userID,
		Amount:         amount,
		Currency:       currency,
		Method:         method,
		Status:         "created",
		ProcessingTime: 0,
		CreatedAt:      time.Now(),
	}

	return c.analyticsService.SavePaymentAnalytics(ctx, paymentAnalytics)
}

func (c *Consumer) handlePaymentCompleted(ctx context.Context, data map[string]interface{}) error {
	// Handle payment completion
	return nil
}

func (c *Consumer) handlePaymentFailed(ctx context.Context, data map[string]interface{}) error {
	// Handle payment failure
	return nil
}

func (c *Consumer) processNotificationEvent(ctx context.Context, data map[string]interface{}) error {
	// Handle notification events for analytics
	return nil
}