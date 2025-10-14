package kafka

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/sirupsen/logrus"
	"github.com/opentracing/opentracing-go"
	"github.com/opentracing/opentracing-go/ext"
	"github.com/uber/jaeger-client-go"
	sharedEvents "github.com/platform/shared-events"
)

// PublisherConfig holds configuration for Kafka publisher
type PublisherConfig struct {
	Brokers       []string
	ClientID      string
	Retries       int
	RetryDelayMs  int
	BatchSize     int
	BatchTimeout  time.Duration
	Compression   kafka.Compression
	RequiredAcks  kafka.RequiredAcks
	Async         bool
}

// DefaultPublisherConfig returns default configuration
func DefaultPublisherConfig() PublisherConfig {
	return PublisherConfig{
		Brokers:      []string{"localhost:9092"},
		ClientID:     "shared-events-publisher",
		Retries:      3,
		RetryDelayMs: 300,
		BatchSize:    100,
		BatchTimeout: 10 * time.Millisecond,
		Compression:  kafka.Snappy,
		RequiredAcks: kafka.RequireAll,
		Async:        false,
	}
}

// Publisher implements EventPublisher interface for Kafka
type Publisher struct {
	writer *kafka.Writer
	logger *logrus.Logger
	tracer opentracing.Tracer
	config PublisherConfig
}

// NewPublisher creates a new Kafka event publisher
func NewPublisher(config PublisherConfig, logger *logrus.Logger) *Publisher {
	writer := &kafka.Writer{
		Addr:         kafka.TCP(config.Brokers...),
		Balancer:     &kafka.LeastBytes{},
		BatchTimeout: config.BatchTimeout,
		BatchSize:    config.BatchSize,
		Async:        config.Async,
		RequiredAcks: config.RequiredAcks,
		Compression:  config.Compression,
	}

	return &Publisher{
		writer: writer,
		logger: logger,
		tracer: opentracing.GlobalTracer(),
		config: config,
	}
}

// PublishEvent publishes a single event to Kafka
func (p *Publisher) PublishEvent(ctx context.Context, topic string, event *sharedEvents.DomainEvent) error {
	// Start tracing span
	span, ctx := opentracing.StartSpanFromContext(ctx, "kafka.publish_event")
	defer span.Finish()
	
	// Set span tags
	ext.Component.Set(span, "kafka-publisher")
	ext.MessageBusDestination.Set(span, topic)
	span.SetTag("event.id", (*event).GetID())
	span.SetTag("event.type", (*event).GetType())
	span.SetTag("event.source", (*event).GetSource())
	span.SetTag("event.subject", (*event).GetSubject())

	eventJSON, err := json.Marshal(event)
	if err != nil {
		ext.Error.Set(span, true)
		span.SetTag("error.message", err.Error())
		p.logger.WithError(err).Error("Failed to marshal event")
		return fmt.Errorf("failed to marshal event: %w", err)
	}

	// Inject tracing context into message headers
	headers := []kafka.Header{
		{Key: "event-id", Value: []byte((*event).GetID())},
		{Key: "event-type", Value: []byte((*event).GetType())},
		{Key: "event-source", Value: []byte((*event).GetSource())},
		{Key: "correlation-id", Value: []byte((*event).GetCorrelationID())},
		{Key: "causation-id", Value: []byte((*event).GetCausationID())},
		{Key: "content-type", Value: []byte("application/json")},
	}

	// Inject span context into headers
	carrier := make(opentracing.TextMapCarrier)
	err = opentracing.GlobalTracer().Inject(span.Context(), opentracing.TextMap, carrier)
	if err == nil {
		for key, value := range carrier {
			headers = append(headers, kafka.Header{Key: key, Value: []byte(value)})
		}
	}

	message := kafka.Message{
		Topic:   topic,
		Key:     []byte((*event).GetSubject()),
		Value:   eventJSON,
		Headers: headers,
		Time:    (*event).GetTime(),
	}

	err = p.writer.WriteMessages(ctx, message)
	if err != nil {
		ext.Error.Set(span, true)
		span.SetTag("error.message", err.Error())
		p.logger.WithError(err).WithField("topic", topic).Error("Failed to publish event")
		return fmt.Errorf("failed to publish event to topic %s: %w", topic, err)
	}

	logFields := logrus.Fields{
		"event_id":   (*event).GetID(),
		"event_type": (*event).GetType(),
		"topic":      topic,
		"subject":    (*event).GetSubject(),
	}
	
	// Add trace ID if available
	if spanCtx, ok := span.Context().(jaeger.SpanContext); ok {
		logFields["trace_id"] = spanCtx.TraceID().String()
	}
	
	p.logger.WithFields(logFields).Info("Event published successfully")

	return nil
}

// PublishEventWithContext publishes a single event to Kafka with context
func (p *Publisher) PublishEventWithContext(ctx context.Context, topic string, event sharedEvents.DomainEvent) error {
	// Start tracing span
	span, ctx := opentracing.StartSpanFromContext(ctx, "kafka.publish_event")
	defer span.Finish()

	span.SetTag("topic", topic)
	span.SetTag("event.id", event.GetID())
	span.SetTag("event.type", event.GetType())
	span.SetTag("event.source", event.GetSource())

	// Validate event
	if err := sharedEvents.ValidateEvent(event); err != nil {
		span.SetTag("error", true)
		span.LogKV("error", err.Error())
		p.logger.WithError(err).WithField("event_id", event.GetID()).Error("Event validation failed")
		return fmt.Errorf("event validation failed: %w", err)
	}

	// Serialize event to JSON
	eventData, err := json.Marshal(event)
	if err != nil {
		span.SetTag("error", true)
		span.LogKV("error", err.Error())
		p.logger.WithError(err).WithField("event_id", event.GetID()).Error("Failed to marshal event")
		return fmt.Errorf("failed to marshal event: %w", err)
	}

	// Create Kafka message
	message := kafka.Message{
		Topic: topic,
		Key:   []byte(event.GetSubject()),
		Value: eventData,
		Headers: []kafka.Header{
			{Key: "event-id", Value: []byte(event.GetID())},
			{Key: "event-type", Value: []byte(event.GetType())},
			{Key: "event-source", Value: []byte(event.GetSource())},
			{Key: "content-type", Value: []byte("application/json")},
		},
		Time: event.GetTime(),
	}

	// Add correlation ID header if present
	if correlationID := event.GetCorrelationID(); correlationID != "" {
		message.Headers = append(message.Headers, kafka.Header{
			Key:   "correlation-id",
			Value: []byte(correlationID),
		})
	}

	// Add causation ID header if present
	if causationID := event.GetCausationID(); causationID != "" {
		message.Headers = append(message.Headers, kafka.Header{
			Key:   "causation-id",
			Value: []byte(causationID),
		})
	}

	// Add tracing headers
	metadata := event.GetMetadata()
	if metadata.TraceID != "" {
		message.Headers = append(message.Headers, kafka.Header{
			Key:   "trace-id",
			Value: []byte(metadata.TraceID),
		})
	}
	if metadata.SpanID != "" {
		message.Headers = append(message.Headers, kafka.Header{
			Key:   "span-id",
			Value: []byte(metadata.SpanID),
		})
	}

	// Inject tracing context into headers
	carrier := make(opentracing.TextMapCarrier)
	if err := p.tracer.Inject(span.Context(), opentracing.TextMap, carrier); err == nil {
		for key, value := range carrier {
			message.Headers = append(message.Headers, kafka.Header{
				Key:   key,
				Value: []byte(value),
			})
		}
	}

	// Publish message
	err = p.writer.WriteMessages(ctx, message)
	if err != nil {
		span.SetTag("error", true)
		span.LogKV("error", err.Error())
		p.logger.WithError(err).WithFields(logrus.Fields{
			"topic":      topic,
			"event_id":   event.GetID(),
			"event_type": event.GetType(),
		}).Error("Failed to publish event")
		return fmt.Errorf("failed to publish event: %w", err)
	}

	p.logger.WithFields(logrus.Fields{
		"topic":      topic,
		"event_id":   event.GetID(),
		"event_type": event.GetType(),
		"subject":    event.GetSubject(),
	}).Info("Event published successfully")

	return nil
}

// PublishEvents publishes multiple events to Kafka
func (p *Publisher) PublishEvents(topic string, events []sharedEvents.DomainEvent) error {
	ctx := context.Background()
	return p.PublishEventsWithContext(ctx, topic, events)
}

// PublishEventsWithContext publishes multiple events to Kafka with context
func (p *Publisher) PublishEventsWithContext(ctx context.Context, topic string, events []sharedEvents.DomainEvent) error {
	// Start tracing span
	span, ctx := opentracing.StartSpanFromContext(ctx, "kafka.publish_events")
	defer span.Finish()

	span.SetTag("topic", topic)
	span.SetTag("event.count", len(events))

	if len(events) == 0 {
		return nil
	}

	messages := make([]kafka.Message, 0, len(events))

	for _, event := range events {
		// Validate event
		if err := sharedEvents.ValidateEvent(event); err != nil {
			span.SetTag("error", true)
			span.LogKV("error", err.Error())
			p.logger.WithError(err).WithField("event_id", event.GetID()).Error("Event validation failed")
			return fmt.Errorf("event validation failed for event %s: %w", event.GetID(), err)
		}

		// Serialize event to JSON
		eventData, err := json.Marshal(event)
		if err != nil {
			span.SetTag("error", true)
			span.LogKV("error", err.Error())
			p.logger.WithError(err).WithField("event_id", event.GetID()).Error("Failed to marshal event")
			return fmt.Errorf("failed to marshal event %s: %w", event.GetID(), err)
		}

		// Create Kafka message
		message := kafka.Message{
			Topic: topic,
			Key:   []byte(event.GetSubject()),
			Value: eventData,
			Headers: []kafka.Header{
				{Key: "event-id", Value: []byte(event.GetID())},
				{Key: "event-type", Value: []byte(event.GetType())},
				{Key: "event-source", Value: []byte(event.GetSource())},
				{Key: "content-type", Value: []byte("application/json")},
			},
			Time: event.GetTime(),
		}

		// Add correlation ID header if present
		if correlationID := event.GetCorrelationID(); correlationID != "" {
			message.Headers = append(message.Headers, kafka.Header{
				Key:   "correlation-id",
				Value: []byte(correlationID),
			})
		}

		// Add causation ID header if present
		if causationID := event.GetCausationID(); causationID != "" {
			message.Headers = append(message.Headers, kafka.Header{
				Key:   "causation-id",
				Value: []byte(causationID),
			})
		}

		// Add tracing headers
		metadata := event.GetMetadata()
		if metadata.TraceID != "" {
			message.Headers = append(message.Headers, kafka.Header{
				Key:   "trace-id",
				Value: []byte(metadata.TraceID),
			})
		}
		if metadata.SpanID != "" {
			message.Headers = append(message.Headers, kafka.Header{
				Key:   "span-id",
				Value: []byte(metadata.SpanID),
			})
		}

		messages = append(messages, message)
	}

	// Publish messages
	err := p.writer.WriteMessages(ctx, messages...)
	if err != nil {
		span.SetTag("error", true)
		span.LogKV("error", err.Error())
		p.logger.WithError(err).WithFields(logrus.Fields{
			"topic":       topic,
			"event_count": len(events),
		}).Error("Failed to publish events")
		return fmt.Errorf("failed to publish events: %w", err)
	}

	p.logger.WithFields(logrus.Fields{
		"topic":       topic,
		"event_count": len(events),
	}).Info("Events published successfully")

	return nil
}

// Close closes the publisher
func (p *Publisher) Close() error {
	if p.writer != nil {
		return p.writer.Close()
	}
	return nil
}