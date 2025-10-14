package events

import (
	"time"

	"github.com/google/uuid"
)

// CreateBaseEvent creates a base event with common fields
func CreateBaseEvent(eventType, source, subject string, data interface{}) BaseEvent {
	return BaseEvent{
		ID:          uuid.New().String(),
		Type:        eventType,
		Source:      source,
		Subject:     subject,
		Time:        time.Now().UTC(),
		DataVersion: "1.0",
		Data:        data,
		Metadata:    EventMetadata{},
	}
}

// CreateUserEvent creates a user domain event
func CreateUserEvent(eventType UserEventType, source, subject string, data UserEventData) UserEvent {
	return UserEvent{
		BaseEvent: CreateBaseEvent(string(eventType), source, subject, data),
		Type:      eventType,
		Data:      data,
	}
}

// CreateOrderEvent creates an order domain event
func CreateOrderEvent(eventType OrderEventType, source, subject string, data OrderEventData) OrderEvent {
	return OrderEvent{
		BaseEvent: CreateBaseEvent(string(eventType), source, subject, data),
		Type:      eventType,
		Data:      data,
	}
}

// CreateProductEvent creates a product domain event
func CreateProductEvent(eventType ProductEventType, source, subject string, data ProductEventData) ProductEvent {
	return ProductEvent{
		BaseEvent: CreateBaseEvent(string(eventType), source, subject, data),
		Type:      eventType,
		Data:      data,
	}
}

// CreatePaymentEvent creates a payment domain event
func CreatePaymentEvent(eventType PaymentEventType, source, subject string, data PaymentEventData) PaymentEvent {
	return PaymentEvent{
		BaseEvent: CreateBaseEvent(string(eventType), source, subject, data),
		Type:      eventType,
		Data:      data,
	}
}

// CreateNotificationEvent creates a notification domain event
func CreateNotificationEvent(eventType NotificationEventType, source, subject string, data NotificationEventData) NotificationEvent {
	return NotificationEvent{
		BaseEvent: CreateBaseEvent(string(eventType), source, subject, data),
		Type:      eventType,
		Data:      data,
	}
}

// CreateAnalyticsEvent creates an analytics domain event
func CreateAnalyticsEvent(eventType AnalyticsEventType, source, subject string, data AnalyticsEventData) AnalyticsEvent {
	return AnalyticsEvent{
		BaseEvent: CreateBaseEvent(string(eventType), source, subject, data),
		Type:      eventType,
		Data:      data,
	}
}

// WithCorrelationID adds a correlation ID to an event
func WithCorrelationID(event BaseEvent, correlationID string) BaseEvent {
	event.CorrelationID = correlationID
	return event
}

// WithCausationID adds a causation ID to an event
func WithCausationID(event BaseEvent, causationID string) BaseEvent {
	event.CausationID = causationID
	return event
}

// WithMetadata adds metadata to an event
func WithMetadata(event BaseEvent, metadata EventMetadata) BaseEvent {
	event.Metadata = metadata
	return event
}

// WithTracing adds tracing information to an event
func WithTracing(event BaseEvent, traceID, spanID string) BaseEvent {
	event.Metadata.TraceID = traceID
	event.Metadata.SpanID = spanID
	return event
}

// WithUserContext adds user context to an event
func WithUserContext(event BaseEvent, userID, sessionID string) BaseEvent {
	event.Metadata.UserID = userID
	event.Metadata.SessionID = sessionID
	return event
}

// WithServiceContext adds service context to an event
func WithServiceContext(event BaseEvent, service, version, environment string) BaseEvent {
	event.Metadata.Service = service
	event.Metadata.Version = version
	event.Metadata.Environment = environment
	return event
}

// WithCustomMetadata adds custom metadata to an event
func WithCustomMetadata(event BaseEvent, key string, value interface{}) BaseEvent {
	if event.Metadata.Custom == nil {
		event.Metadata.Custom = make(map[string]interface{})
	}
	event.Metadata.Custom[key] = value
	return event
}

// CreateEventChain creates a chain of events with proper causation
func CreateEventChain(events []BaseEvent) []BaseEvent {
	if len(events) == 0 {
		return events
	}

	// Set correlation ID for all events
	correlationID := events[0].ID
	for i := range events {
		events[i].CorrelationID = correlationID
	}

	// Set causation chain
	for i := 1; i < len(events); i++ {
		events[i].CausationID = events[i-1].ID
	}

	return events
}

// ValidateEvent validates an event structure
func ValidateEvent(event DomainEvent) error {
	if event.GetID() == "" {
		return ErrInvalidEventID
	}
	if event.GetType() == "" {
		return ErrInvalidEventType
	}
	if event.GetSource() == "" {
		return ErrInvalidEventSource
	}
	if event.GetTime().IsZero() {
		return ErrInvalidEventTime
	}
	return nil
}