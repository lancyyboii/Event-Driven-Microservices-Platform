package kafka

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/sirupsen/logrus"
	"github.com/opentracing/opentracing-go"
	sharedEvents "github.com/platform/shared-events"
)

// ConsumerConfig holds configuration for Kafka consumer
type ConsumerConfig struct {
	Brokers       []string
	GroupID       string
	Topic         string
	Partition     int
	MinBytes      int
	MaxBytes      int
	MaxWait       time.Duration
	CommitInterval time.Duration
	StartOffset   int64
}

// DefaultConsumerConfig returns default configuration
func DefaultConsumerConfig() ConsumerConfig {
	return ConsumerConfig{
		Brokers:        []string{"localhost:9092"},
		GroupID:        "shared-events-consumer",
		Partition:      0,
		MinBytes:       10e3, // 10KB
		MaxBytes:       10e6, // 10MB
		MaxWait:        1 * time.Second,
		CommitInterval: 1 * time.Second,
		StartOffset:    kafka.LastOffset,
	}
}

// Consumer implements event consumption from Kafka
type Consumer struct {
	reader   *kafka.Reader
	logger   *logrus.Logger
	tracer   opentracing.Tracer
	config   ConsumerConfig
	handlers map[string]sharedEvents.EventHandler
	running  bool
}

// NewConsumer creates a new Kafka event consumer
func NewConsumer(config ConsumerConfig, logger *logrus.Logger) *Consumer {
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:        config.Brokers,
		GroupID:        config.GroupID,
		Topic:          config.Topic,
		Partition:      config.Partition,
		MinBytes:       config.MinBytes,
		MaxBytes:       config.MaxBytes,
		MaxWait:        config.MaxWait,
		CommitInterval: config.CommitInterval,
		StartOffset:    config.StartOffset,
	})

	return &Consumer{
		reader:   reader,
		logger:   logger,
		tracer:   opentracing.GlobalTracer(),
		config:   config,
		handlers: make(map[string]sharedEvents.EventHandler),
		running:  false,
	}
}

// RegisterHandler registers an event handler for specific event types
func (c *Consumer) RegisterHandler(handler sharedEvents.EventHandler) {
	for _, eventType := range handler.GetEventTypes() {
		c.handlers[eventType] = handler
		c.logger.WithField("event_type", eventType).Info("Event handler registered")
	}
}

// Start starts consuming events
func (c *Consumer) Start(ctx context.Context) error {
	if c.running {
		return fmt.Errorf("consumer is already running")
	}

	c.running = true
	c.logger.WithFields(logrus.Fields{
		"topic":    c.config.Topic,
		"group_id": c.config.GroupID,
	}).Info("Starting Kafka consumer")

	for c.running {
		select {
		case <-ctx.Done():
			c.logger.Info("Consumer context cancelled, stopping")
			return ctx.Err()
		default:
			if err := c.consumeMessage(ctx); err != nil {
				c.logger.WithError(err).Error("Error consuming message")
				// Continue consuming even if there's an error with one message
				time.Sleep(100 * time.Millisecond)
			}
		}
	}

	return nil
}

// Stop stops the consumer
func (c *Consumer) Stop() error {
	c.running = false
	if c.reader != nil {
		return c.reader.Close()
	}
	return nil
}

// consumeMessage consumes a single message from Kafka
func (c *Consumer) consumeMessage(ctx context.Context) error {
	// Read message with timeout
	message, err := c.reader.FetchMessage(ctx)
	if err != nil {
		return fmt.Errorf("failed to fetch message: %w", err)
	}

	// Start tracing span
	span, ctx := opentracing.StartSpanFromContext(ctx, "kafka.consume_message")
	defer span.Finish()

	span.SetTag("topic", message.Topic)
	span.SetTag("partition", message.Partition)
	span.SetTag("offset", message.Offset)

	// Extract tracing context from headers
	carrier := make(opentracing.TextMapCarrier)
	for _, header := range message.Headers {
		carrier[header.Key] = string(header.Value)
	}

	spanContext, err := c.tracer.Extract(opentracing.TextMap, carrier)
	if err == nil {
		span = c.tracer.StartSpan("kafka.consume_message", opentracing.ChildOf(spanContext))
		defer span.Finish()
	}

	// Get event type from headers
	var eventType string
	for _, header := range message.Headers {
		if header.Key == "event-type" {
			eventType = string(header.Value)
			break
		}
	}

	if eventType == "" {
		span.SetTag("error", true)
		span.LogKV("error", "event type not found in headers")
		c.logger.WithField("offset", message.Offset).Error("Event type not found in message headers")
		return c.commitMessage(ctx, message)
	}

	span.SetTag("event.type", eventType)

	// Find handler for event type
	handler, exists := c.handlers[eventType]
	if !exists {
		span.SetTag("error", true)
		span.LogKV("error", "no handler found for event type")
		c.logger.WithField("event_type", eventType).Warn("No handler found for event type")
		return c.commitMessage(ctx, message)
	}

	// Deserialize event
	event, err := c.deserializeEvent(message.Value, eventType)
	if err != nil {
		span.SetTag("error", true)
		span.LogKV("error", err.Error())
		c.logger.WithError(err).WithField("event_type", eventType).Error("Failed to deserialize event")
		return c.commitMessage(ctx, message)
	}

	span.SetTag("event.id", event.GetID())
	span.SetTag("event.source", event.GetSource())

	// Handle event
	if err := handler.HandleEvent(event); err != nil {
		span.SetTag("error", true)
		span.LogKV("error", err.Error())
		c.logger.WithError(err).WithFields(logrus.Fields{
			"event_id":   event.GetID(),
			"event_type": eventType,
		}).Error("Event handler failed")
		// Don't commit message on handler failure to allow retry
		return err
	}

	c.logger.WithFields(logrus.Fields{
		"event_id":   event.GetID(),
		"event_type": eventType,
		"offset":     message.Offset,
	}).Info("Event processed successfully")

	// Commit message
	return c.commitMessage(ctx, message)
}

// commitMessage commits a message
func (c *Consumer) commitMessage(ctx context.Context, message kafka.Message) error {
	if err := c.reader.CommitMessages(ctx, message); err != nil {
		c.logger.WithError(err).WithField("offset", message.Offset).Error("Failed to commit message")
		return fmt.Errorf("failed to commit message: %w", err)
	}
	return nil
}

// deserializeEvent deserializes an event from JSON based on event type
func (c *Consumer) deserializeEvent(data []byte, eventType string) (sharedEvents.DomainEvent, error) {
	switch {
	case isUserEventType(eventType):
		var event sharedEvents.UserEvent
		if err := json.Unmarshal(data, &event); err != nil {
			return nil, fmt.Errorf("failed to unmarshal user event: %w", err)
		}
		return event, nil

	case isOrderEventType(eventType):
		var event sharedEvents.OrderEvent
		if err := json.Unmarshal(data, &event); err != nil {
			return nil, fmt.Errorf("failed to unmarshal order event: %w", err)
		}
		return event, nil

	case isProductEventType(eventType):
		var event sharedEvents.ProductEvent
		if err := json.Unmarshal(data, &event); err != nil {
			return nil, fmt.Errorf("failed to unmarshal product event: %w", err)
		}
		return event, nil

	case isPaymentEventType(eventType):
		var event sharedEvents.PaymentEvent
		if err := json.Unmarshal(data, &event); err != nil {
			return nil, fmt.Errorf("failed to unmarshal payment event: %w", err)
		}
		return event, nil

	case isNotificationEventType(eventType):
		var event sharedEvents.NotificationEvent
		if err := json.Unmarshal(data, &event); err != nil {
			return nil, fmt.Errorf("failed to unmarshal notification event: %w", err)
		}
		return event, nil

	case isAnalyticsEventType(eventType):
		var event sharedEvents.AnalyticsEvent
		if err := json.Unmarshal(data, &event); err != nil {
			return nil, fmt.Errorf("failed to unmarshal analytics event: %w", err)
		}
		return event, nil

	default:
		return nil, fmt.Errorf("unknown event type: %s", eventType)
	}
}

// Helper functions to check event types
func isUserEventType(eventType string) bool {
	userTypes := []string{
		string(sharedEvents.UserCreated),
		string(sharedEvents.UserUpdated),
		string(sharedEvents.UserDeleted),
		string(sharedEvents.UserActivated),
		string(sharedEvents.UserSuspended),
		string(sharedEvents.UserLoggedIn),
		string(sharedEvents.UserLoggedOut),
	}
	for _, t := range userTypes {
		if t == eventType {
			return true
		}
	}
	return false
}

func isOrderEventType(eventType string) bool {
	orderTypes := []string{
		string(sharedEvents.OrderCreated),
		string(sharedEvents.OrderUpdated),
		string(sharedEvents.OrderCancelled),
		string(sharedEvents.OrderCompleted),
		string(sharedEvents.OrderShipped),
		string(sharedEvents.OrderDelivered),
		string(sharedEvents.OrderReturned),
	}
	for _, t := range orderTypes {
		if t == eventType {
			return true
		}
	}
	return false
}

func isProductEventType(eventType string) bool {
	productTypes := []string{
		string(sharedEvents.ProductCreated),
		string(sharedEvents.ProductUpdated),
		string(sharedEvents.ProductDeleted),
		string(sharedEvents.ProductPriceChanged),
		string(sharedEvents.InventoryUpdated),
		string(sharedEvents.InventoryLow),
		string(sharedEvents.InventoryOut),
	}
	for _, t := range productTypes {
		if t == eventType {
			return true
		}
	}
	return false
}

func isPaymentEventType(eventType string) bool {
	paymentTypes := []string{
		string(sharedEvents.PaymentCreated),
		string(sharedEvents.PaymentUpdated),
		string(sharedEvents.PaymentCompleted),
		string(sharedEvents.PaymentFailed),
		string(sharedEvents.PaymentCancelled),
		string(sharedEvents.PaymentRefunded),
	}
	for _, t := range paymentTypes {
		if t == eventType {
			return true
		}
	}
	return false
}

func isNotificationEventType(eventType string) bool {
	notificationTypes := []string{
		string(sharedEvents.NotificationCreated),
		string(sharedEvents.NotificationSent),
		string(sharedEvents.NotificationFailed),
		string(sharedEvents.NotificationRead),
	}
	for _, t := range notificationTypes {
		if t == eventType {
			return true
		}
	}
	return false
}

func isAnalyticsEventType(eventType string) bool {
	analyticsTypes := []string{
		string(sharedEvents.AnalyticsPageView),
		string(sharedEvents.AnalyticsUserAction),
		string(sharedEvents.AnalyticsConversion),
		string(sharedEvents.AnalyticsError),
		string(sharedEvents.AnalyticsPerformance),
		string(sharedEvents.AnalyticsCustom),
	}
	for _, t := range analyticsTypes {
		if t == eventType {
			return true
		}
	}
	return false
}