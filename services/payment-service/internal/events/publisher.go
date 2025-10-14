package events

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/google/uuid"
	"github.com/platform/shared-events"
	"github.com/platform/shared-events/kafka"
	"github.com/platform/shared-events/tracing"
	"github.com/payment-service/internal/config"
)

// EventType represents the type of event
type EventType string

const (
	// Payment events
	EventPaymentCreated   EventType = "payment.created"
	EventPaymentUpdated   EventType = "payment.updated"
	EventPaymentCompleted EventType = "payment.completed"
	EventPaymentFailed    EventType = "payment.failed"
	EventPaymentCancelled EventType = "payment.cancelled"
	EventPaymentRefunded  EventType = "payment.refunded"

	// Transaction events
	EventTransactionCreated   EventType = "transaction.created"
	EventTransactionCompleted EventType = "transaction.completed"
	EventTransactionFailed    EventType = "transaction.failed"

	// Refund events
	EventRefundCreated   EventType = "refund.created"
	EventRefundCompleted EventType = "refund.completed"
	EventRefundFailed    EventType = "refund.failed"

	// Card events
	EventCardAdded   EventType = "card.added"
	EventCardRemoved EventType = "card.removed"
	EventCardUpdated EventType = "card.updated"

	// Webhook events
	EventWebhookReceived EventType = "webhook.received"
	EventWebhookProcessed EventType = "webhook.processed"
	EventWebhookFailed   EventType = "webhook.failed"
)

// Event represents a domain event
type Event struct {
	ID          string                 `json:"id"`
	Type        EventType              `json:"type"`
	Source      string                 `json:"source"`
	Subject     string                 `json:"subject"`
	Data        map[string]interface{} `json:"data"`
	Metadata    map[string]interface{} `json:"metadata"`
	Timestamp   time.Time              `json:"timestamp"`
	Version     string                 `json:"version"`
	CorrelationID string               `json:"correlation_id,omitempty"`
}

// PaymentEventData represents payment-specific event data
type PaymentEventData struct {
	PaymentID         string    `json:"payment_id"`
	OrderID           string    `json:"order_id"`
	UserID            string    `json:"user_id"`
	Amount            int64     `json:"amount"`
	Currency          string    `json:"currency"`
	Status            string    `json:"status"`
	PaymentMethod     string    `json:"payment_method"`
	PaymentIntentID   string    `json:"payment_intent_id,omitempty"`
	ExternalPaymentID string    `json:"external_payment_id,omitempty"`
	Description       string    `json:"description,omitempty"`
	FailureReason     string    `json:"failure_reason,omitempty"`
	ProcessedAt       *time.Time `json:"processed_at,omitempty"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

// TransactionEventData represents transaction-specific event data
type TransactionEventData struct {
	TransactionID     string    `json:"transaction_id"`
	PaymentID         string    `json:"payment_id"`
	Type              string    `json:"type"`
	Status            string    `json:"status"`
	Amount            int64     `json:"amount"`
	Currency          string    `json:"currency"`
	ExternalTxnID     string    `json:"external_txn_id,omitempty"`
	ProcessorFee      int64     `json:"processor_fee"`
	NetAmount         int64     `json:"net_amount"`
	FailureCode       string    `json:"failure_code,omitempty"`
	FailureMessage    string    `json:"failure_message,omitempty"`
	ProcessedAt       *time.Time `json:"processed_at,omitempty"`
	CreatedAt         time.Time `json:"created_at"`
}

// RefundEventData represents refund-specific event data
type RefundEventData struct {
	RefundID          string    `json:"refund_id"`
	PaymentID         string    `json:"payment_id"`
	Amount            int64     `json:"amount"`
	Currency          string    `json:"currency"`
	Status            string    `json:"status"`
	Reason            string    `json:"reason,omitempty"`
	Description       string    `json:"description,omitempty"`
	ExternalRefundID  string    `json:"external_refund_id,omitempty"`
	FailureReason     string    `json:"failure_reason,omitempty"`
	ProcessedAt       *time.Time `json:"processed_at,omitempty"`
	CreatedAt         time.Time `json:"created_at"`
}

// CardEventData represents card-specific event data
type CardEventData struct {
	CardID      string    `json:"card_id"`
	UserID      string    `json:"user_id"`
	Last4       string    `json:"last4"`
	Brand       string    `json:"brand"`
	ExpMonth    int       `json:"exp_month"`
	ExpYear     int       `json:"exp_year"`
	Country     string    `json:"country,omitempty"`
	Funding     string    `json:"funding,omitempty"`
	IsDefault   bool      `json:"is_default"`
	CreatedAt   time.Time `json:"created_at"`
}

// WebhookEventData represents webhook-specific event data
type WebhookEventData struct {
	WebhookID     string    `json:"webhook_id"`
	EventID       string    `json:"event_id"`
	EventType     string    `json:"event_type"`
	PaymentID     string    `json:"payment_id,omitempty"`
	Processed     bool      `json:"processed"`
	FailureCount  int       `json:"failure_count"`
	LastFailure   string    `json:"last_failure,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

// Publisher defines the interface for event publishing
type Publisher interface {
	PublishPaymentEvent(ctx context.Context, eventType EventType, data PaymentEventData, correlationID string) error
	PublishTransactionEvent(ctx context.Context, eventType EventType, data TransactionEventData, correlationID string) error
	PublishRefundEvent(ctx context.Context, eventType EventType, data RefundEventData, correlationID string) error
	PublishCardEvent(ctx context.Context, eventType EventType, data CardEventData, correlationID string) error
	PublishWebhookEvent(ctx context.Context, eventType EventType, data WebhookEventData, correlationID string) error
	Close() error
}

// kafkaPublisher implements Publisher interface using shared events library
type kafkaPublisher struct {
	publisher *kafka.Publisher
	config    *config.Config
}

// NewKafkaPublisher creates a new Kafka publisher using shared events library
func NewKafkaPublisher(cfg *config.Config) (Publisher, error) {
	// Initialize tracing
	tracingConfig := tracing.DefaultConfig()
	tracingConfig.ServiceName = "payment-service"
	tracingConfig.JaegerEndpoint = cfg.Jaeger.Endpoint
	tracingConfig.SamplingRate = cfg.Jaeger.SamplingRate
	
	tracer, closer, err := tracing.InitTracer(tracingConfig)
	if err != nil {
		log.Printf("Failed to initialize tracer: %v", err)
	} else {
		defer closer.Close()
	}

	// Create Kafka publisher config
	kafkaConfig := &kafka.Config{
		Brokers: cfg.Kafka.Brokers,
		Topic:   cfg.Kafka.PaymentsTopic,
	}

	publisher, err := kafka.NewPublisher(kafkaConfig)
	if err != nil {
		return nil, fmt.Errorf("failed to create Kafka publisher: %w", err)
	}

	return &kafkaPublisher{
		publisher: publisher,
		config:    cfg,
	}, nil
}

// PublishPaymentEvent publishes a payment-related event
func (p *kafkaPublisher) PublishPaymentEvent(ctx context.Context, eventType EventType, data PaymentEventData, correlationID string) error {
	event := p.createSharedEvent(string(eventType), "payment", data.PaymentID, data, correlationID)
	return p.publisher.PublishEventWithContext(ctx, event)
}

// PublishTransactionEvent publishes a transaction-related event
func (p *kafkaPublisher) PublishTransactionEvent(ctx context.Context, eventType EventType, data TransactionEventData, correlationID string) error {
	event := p.createSharedEvent(string(eventType), "transaction", data.TransactionID, data, correlationID)
	return p.publisher.PublishEventWithContext(ctx, event)
}

// PublishRefundEvent publishes a refund-related event
func (p *kafkaPublisher) PublishRefundEvent(ctx context.Context, eventType EventType, data RefundEventData, correlationID string) error {
	event := p.createSharedEvent(string(eventType), "refund", data.RefundID, data, correlationID)
	return p.publisher.PublishEventWithContext(ctx, event)
}

// PublishCardEvent publishes a card-related event
func (p *kafkaPublisher) PublishCardEvent(ctx context.Context, eventType EventType, data CardEventData, correlationID string) error {
	event := p.createSharedEvent(string(eventType), "card", data.CardID, data, correlationID)
	return p.publisher.PublishEventWithContext(ctx, event)
}

// PublishWebhookEvent publishes a webhook-related event
func (p *kafkaPublisher) PublishWebhookEvent(ctx context.Context, eventType EventType, data WebhookEventData, correlationID string) error {
	event := p.createSharedEvent(string(eventType), "webhook", data.WebhookID, data, correlationID)
	return p.publisher.PublishEventWithContext(ctx, event)
}

// createSharedEvent creates a new event using the shared events library format
func (p *kafkaPublisher) createSharedEvent(eventType, entityType, entityID string, data interface{}, correlationID string) *events.Event {
	// Convert data to map[string]interface{} for JSON serialization
	dataBytes, _ := json.Marshal(data)
	var dataMap map[string]interface{}
	json.Unmarshal(dataBytes, &dataMap)

	return &events.Event{
		ID:            uuid.New().String(),
		Type:          eventType,
		Source:        "payment-service",
		Subject:       fmt.Sprintf("%s.%s", entityType, entityID),
		Data:          dataMap,
		Metadata: map[string]interface{}{
			"service":     "payment-service",
			"entity_type": entityType,
			"entity_id":   entityID,
			"version":     "1.0",
		},
		Timestamp:     time.Now().UTC(),
		CorrelationID: correlationID,
	}
}

// Close closes the Kafka publisher
func (p *kafkaPublisher) Close() error {
	if p.publisher != nil {
		return p.publisher.Close()
	}
	return nil
}

// Helper functions for creating event data

// NewPaymentEventData creates PaymentEventData from payment model
func NewPaymentEventData(payment interface{}) PaymentEventData {
	// This would typically convert from your payment model
	// For now, returning a basic structure
	return PaymentEventData{
		// Fields would be populated from the payment model
	}
}

// NewTransactionEventData creates TransactionEventData from transaction model
func NewTransactionEventData(transaction interface{}) TransactionEventData {
	// This would typically convert from your transaction model
	return TransactionEventData{
		// Fields would be populated from the transaction model
	}
}

// NewRefundEventData creates RefundEventData from refund model
func NewRefundEventData(refund interface{}) RefundEventData {
	// This would typically convert from your refund model
	return RefundEventData{
		// Fields would be populated from the refund model
	}
}

// NewCardEventData creates CardEventData from card model
func NewCardEventData(card interface{}) CardEventData {
	// This would typically convert from your card model
	return CardEventData{
		// Fields would be populated from the card model
	}
}

// NewWebhookEventData creates WebhookEventData from webhook model
func NewWebhookEventData(webhook interface{}) WebhookEventData {
	// This would typically convert from your webhook model
	return WebhookEventData{
		// Fields would be populated from the webhook model
	}
}