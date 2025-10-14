package events

import "errors"

// Event validation errors
var (
	ErrInvalidEventID     = errors.New("event ID cannot be empty")
	ErrInvalidEventType   = errors.New("event type cannot be empty")
	ErrInvalidEventSource = errors.New("event source cannot be empty")
	ErrInvalidEventTime   = errors.New("event time cannot be zero")
	ErrInvalidEventData   = errors.New("event data is invalid")
)

// Publisher errors
var (
	ErrPublisherNotConnected = errors.New("publisher is not connected")
	ErrPublisherClosed       = errors.New("publisher is closed")
	ErrPublishTimeout        = errors.New("publish operation timed out")
	ErrPublishFailed         = errors.New("failed to publish event")
)

// Consumer errors
var (
	ErrConsumerNotConnected = errors.New("consumer is not connected")
	ErrConsumerClosed       = errors.New("consumer is closed")
	ErrConsumerTimeout      = errors.New("consumer operation timed out")
	ErrHandlerNotFound      = errors.New("event handler not found")
	ErrHandlerFailed        = errors.New("event handler failed")
)

// Serialization errors
var (
	ErrSerializationFailed   = errors.New("failed to serialize event")
	ErrDeserializationFailed = errors.New("failed to deserialize event")
	ErrInvalidEventFormat    = errors.New("invalid event format")
)

// Topic errors
var (
	ErrInvalidTopic = errors.New("invalid topic name")
	ErrTopicNotFound = errors.New("topic not found")
)