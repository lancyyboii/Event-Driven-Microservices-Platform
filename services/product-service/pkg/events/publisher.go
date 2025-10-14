package events

import (
	"context"

	"github.com/platform/shared-events"
	"github.com/platform/shared-events/kafka"
	kafkago "github.com/segmentio/kafka-go"
	"github.com/sirupsen/logrus"
)

// Publisher handles event publishing to Kafka using shared events library
type Publisher struct {
	publisher *kafka.Publisher
}

// NewPublisher creates a new event publisher
func NewPublisher(brokers []string, logger *logrus.Logger) *Publisher {
	config := kafka.PublisherConfig{
		Brokers:      brokers,
		ClientID:     "product-service",
		Retries:      3,
		RetryDelayMs: 300,
		BatchSize:    100,
		Compression:  kafkago.Snappy,
	}

	publisher := kafka.NewPublisher(config, logger)

	return &Publisher{
		publisher: publisher,
	}
}

// Close closes the publisher
func (p *Publisher) Close() error {
	return p.publisher.Close()
}

// Event type alias for shared events
type Event = events.DomainEvent

// PublishEvent publishes an event to Kafka
func (p *Publisher) PublishEvent(ctx context.Context, topic string, event Event) error {
	return p.publisher.PublishEventWithContext(ctx, topic, event)
}

// PublishEvents publishes multiple events to Kafka
func (p *Publisher) PublishEvents(ctx context.Context, topic string, events []Event) error {
	return p.publisher.PublishEvents(topic, events)
}

// CreateProductEvent creates a new product event using shared events library
func CreateProductEvent(eventType events.ProductEventType, source, subject string, data events.ProductEventData) events.ProductEvent {
	return events.CreateProductEvent(eventType, source, subject, data)
}