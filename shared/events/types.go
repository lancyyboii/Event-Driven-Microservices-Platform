package events

import (
	"time"
)

// BaseEvent represents the base structure for all domain events
type BaseEvent struct {
	ID            string                 `json:"id"`
	Type          string                 `json:"type"`
	Source        string                 `json:"source"`
	Subject       string                 `json:"subject"`
	Time          time.Time              `json:"time"`
	DataVersion   string                 `json:"dataVersion"`
	Data          interface{}            `json:"data"`
	Metadata      EventMetadata          `json:"metadata"`
	CorrelationID string                 `json:"correlationId,omitempty"`
	CausationID   string                 `json:"causationId,omitempty"`
}

// EventMetadata contains metadata about the event
type EventMetadata struct {
	Service     string                 `json:"service"`
	Version     string                 `json:"version"`
	Environment string                 `json:"environment"`
	TraceID     string                 `json:"traceId,omitempty"`
	SpanID      string                 `json:"spanId,omitempty"`
	UserID      string                 `json:"userId,omitempty"`
	SessionID   string                 `json:"sessionId,omitempty"`
	RequestID   string                 `json:"requestId,omitempty"`
	Custom      map[string]interface{} `json:"custom,omitempty"`
}

// User Event Types
type UserEventType string

const (
	UserCreated   UserEventType = "user.created"
	UserUpdated   UserEventType = "user.updated"
	UserDeleted   UserEventType = "user.deleted"
	UserActivated UserEventType = "user.activated"
	UserSuspended UserEventType = "user.suspended"
	UserLoggedIn  UserEventType = "user.logged_in"
	UserLoggedOut UserEventType = "user.logged_out"
)

// UserEventData represents user-specific event data
type UserEventData struct {
	UserID    string    `json:"userId"`
	Email     string    `json:"email"`
	Username  string    `json:"username,omitempty"`
	FirstName string    `json:"firstName,omitempty"`
	LastName  string    `json:"lastName,omitempty"`
	Role      string    `json:"role,omitempty"`
	Status    string    `json:"status,omitempty"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// UserEvent represents a user domain event
type UserEvent struct {
	BaseEvent
	Type UserEventType `json:"type"`
	Data UserEventData `json:"data"`
}

// Order Event Types
type OrderEventType string

const (
	OrderCreated   OrderEventType = "order.created"
	OrderUpdated   OrderEventType = "order.updated"
	OrderCancelled OrderEventType = "order.cancelled"
	OrderCompleted OrderEventType = "order.completed"
	OrderShipped   OrderEventType = "order.shipped"
	OrderDelivered OrderEventType = "order.delivered"
	OrderReturned  OrderEventType = "order.returned"
)

// OrderStatus represents the status of an order
type OrderStatus string

const (
	OrderStatusPending   OrderStatus = "pending"
	OrderStatusConfirmed OrderStatus = "confirmed"
	OrderStatusProcessing OrderStatus = "processing"
	OrderStatusShipped   OrderStatus = "shipped"
	OrderStatusDelivered OrderStatus = "delivered"
	OrderStatusCancelled OrderStatus = "cancelled"
	OrderStatusReturned  OrderStatus = "returned"
)

// OrderItem represents an item in an order
type OrderItem struct {
	ProductID string  `json:"productId"`
	Name      string  `json:"name"`
	Quantity  int     `json:"quantity"`
	Price     float64 `json:"price"`
	Total     float64 `json:"total"`
}

// OrderEventData represents order-specific event data
type OrderEventData struct {
	OrderID      string      `json:"orderId"`
	UserID       string      `json:"userId"`
	Items        []OrderItem `json:"items"`
	TotalAmount  float64     `json:"totalAmount"`
	Currency     string      `json:"currency"`
	Status       OrderStatus `json:"status"`
	ShippingAddr string      `json:"shippingAddress,omitempty"`
	BillingAddr  string      `json:"billingAddress,omitempty"`
	PaymentID    string      `json:"paymentId,omitempty"`
	CreatedAt    time.Time   `json:"createdAt"`
	UpdatedAt    time.Time   `json:"updatedAt"`
}

// OrderEvent represents an order domain event
type OrderEvent struct {
	BaseEvent
	Type OrderEventType `json:"type"`
	Data OrderEventData `json:"data"`
}

// Product Event Types
type ProductEventType string

const (
	ProductCreated      ProductEventType = "product.created"
	ProductUpdated      ProductEventType = "product.updated"
	ProductDeleted      ProductEventType = "product.deleted"
	ProductPriceChanged ProductEventType = "product.price_changed"
	InventoryUpdated    ProductEventType = "inventory.updated"
	InventoryLow        ProductEventType = "inventory.low"
	InventoryOut        ProductEventType = "inventory.out"
)

// ProductEventData represents product-specific event data
type ProductEventData struct {
	ProductID   string    `json:"productId"`
	Name        string    `json:"name"`
	Description string    `json:"description,omitempty"`
	Price       float64   `json:"price"`
	Currency    string    `json:"currency"`
	Category    string    `json:"category,omitempty"`
	SKU         string    `json:"sku,omitempty"`
	Stock       int       `json:"stock"`
	Status      string    `json:"status,omitempty"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// ProductEvent represents a product domain event
type ProductEvent struct {
	BaseEvent
	Type ProductEventType `json:"type"`
	Data ProductEventData `json:"data"`
}

// Payment Event Types
type PaymentEventType string

const (
	PaymentCreated   PaymentEventType = "payment.created"
	PaymentUpdated   PaymentEventType = "payment.updated"
	PaymentCompleted PaymentEventType = "payment.completed"
	PaymentFailed    PaymentEventType = "payment.failed"
	PaymentCancelled PaymentEventType = "payment.cancelled"
	PaymentRefunded  PaymentEventType = "payment.refunded"
)

// PaymentStatus represents the status of a payment
type PaymentStatus string

const (
	PaymentStatusPending   PaymentStatus = "pending"
	PaymentStatusCompleted PaymentStatus = "completed"
	PaymentStatusFailed    PaymentStatus = "failed"
	PaymentStatusCancelled PaymentStatus = "cancelled"
	PaymentStatusRefunded  PaymentStatus = "refunded"
)

// PaymentEventData represents payment-specific event data
type PaymentEventData struct {
	PaymentID         string         `json:"paymentId"`
	OrderID           string         `json:"orderId"`
	UserID            string         `json:"userId"`
	Amount            float64        `json:"amount"`
	Currency          string         `json:"currency"`
	Status            PaymentStatus  `json:"status"`
	PaymentMethod     string         `json:"paymentMethod"`
	PaymentIntentID   string         `json:"paymentIntentId,omitempty"`
	ExternalPaymentID string         `json:"externalPaymentId,omitempty"`
	Description       string         `json:"description,omitempty"`
	FailureReason     string         `json:"failureReason,omitempty"`
	ProcessedAt       *time.Time     `json:"processedAt,omitempty"`
	CreatedAt         time.Time      `json:"createdAt"`
	UpdatedAt         time.Time      `json:"updatedAt"`
}

// PaymentEvent represents a payment domain event
type PaymentEvent struct {
	BaseEvent
	Type PaymentEventType `json:"type"`
	Data PaymentEventData `json:"data"`
}

// Notification Event Types
type NotificationEventType string

const (
	NotificationCreated NotificationEventType = "notification.created"
	NotificationSent    NotificationEventType = "notification.sent"
	NotificationFailed  NotificationEventType = "notification.failed"
	NotificationRead    NotificationEventType = "notification.read"
)

// NotificationChannel represents the channel for notifications
type NotificationChannel string

const (
	NotificationChannelEmail NotificationChannel = "email"
	NotificationChannelSMS   NotificationChannel = "sms"
	NotificationChannelPush  NotificationChannel = "push"
	NotificationChannelInApp NotificationChannel = "in_app"
)

// NotificationPriority represents the priority of notifications
type NotificationPriority string

const (
	NotificationPriorityLow    NotificationPriority = "low"
	NotificationPriorityMedium NotificationPriority = "medium"
	NotificationPriorityHigh   NotificationPriority = "high"
	NotificationPriorityUrgent NotificationPriority = "urgent"
)

// NotificationEventData represents notification-specific event data
type NotificationEventData struct {
	NotificationID string                `json:"notificationId"`
	UserID         string                `json:"userId"`
	Channel        NotificationChannel   `json:"channel"`
	Priority       NotificationPriority  `json:"priority"`
	Subject        string                `json:"subject"`
	Message        string                `json:"message"`
	TemplateID     string                `json:"templateId,omitempty"`
	TemplateData   map[string]interface{} `json:"templateData,omitempty"`
	Recipient      string                `json:"recipient"`
	Status         string                `json:"status"`
	SentAt         *time.Time            `json:"sentAt,omitempty"`
	ReadAt         *time.Time            `json:"readAt,omitempty"`
	FailureReason  string                `json:"failureReason,omitempty"`
	CreatedAt      time.Time             `json:"createdAt"`
	UpdatedAt      time.Time             `json:"updatedAt"`
}

// NotificationEvent represents a notification domain event
type NotificationEvent struct {
	BaseEvent
	Type NotificationEventType `json:"type"`
	Data NotificationEventData `json:"data"`
}

// Analytics Event Types
type AnalyticsEventType string

const (
	AnalyticsPageView      AnalyticsEventType = "analytics.page_view"
	AnalyticsUserAction    AnalyticsEventType = "analytics.user_action"
	AnalyticsConversion    AnalyticsEventType = "analytics.conversion"
	AnalyticsError         AnalyticsEventType = "analytics.error"
	AnalyticsPerformance   AnalyticsEventType = "analytics.performance"
	AnalyticsCustom        AnalyticsEventType = "analytics.custom"
)

// AnalyticsEventData represents analytics-specific event data
type AnalyticsEventData struct {
	EventID    string                 `json:"eventId"`
	UserID     string                 `json:"userId,omitempty"`
	SessionID  string                 `json:"sessionId,omitempty"`
	Page       string                 `json:"page,omitempty"`
	Action     string                 `json:"action,omitempty"`
	Category   string                 `json:"category,omitempty"`
	Label      string                 `json:"label,omitempty"`
	Value      float64                `json:"value,omitempty"`
	Properties map[string]interface{} `json:"properties,omitempty"`
	Timestamp  time.Time              `json:"timestamp"`
}

// AnalyticsEvent represents an analytics domain event
type AnalyticsEvent struct {
	BaseEvent
	Type AnalyticsEventType `json:"type"`
	Data AnalyticsEventData `json:"data"`
}

// DomainEvent is a union type for all domain events
type DomainEvent interface {
	GetID() string
	GetType() string
	GetSource() string
	GetSubject() string
	GetTime() time.Time
	GetCorrelationID() string
	GetCausationID() string
	GetMetadata() EventMetadata
}

// Implement DomainEvent interface for all event types
func (e BaseEvent) GetID() string            { return e.ID }
func (e BaseEvent) GetType() string          { return e.Type }
func (e BaseEvent) GetSource() string        { return e.Source }
func (e BaseEvent) GetSubject() string       { return e.Subject }
func (e BaseEvent) GetTime() time.Time       { return e.Time }
func (e BaseEvent) GetCorrelationID() string { return e.CorrelationID }
func (e BaseEvent) GetCausationID() string   { return e.CausationID }
func (e BaseEvent) GetMetadata() EventMetadata { return e.Metadata }

// Event Topics
const (
	TopicUsers         = "users"
	TopicOrders        = "orders"
	TopicProducts      = "products"
	TopicPayments      = "payments"
	TopicNotifications = "notifications"
	TopicAnalytics     = "analytics"
)

// EventPublisher defines the interface for publishing events
type EventPublisher interface {
	PublishEvent(topic string, event DomainEvent) error
	PublishEvents(topic string, events []DomainEvent) error
	Close() error
}

// EventHandler defines the interface for handling events
type EventHandler interface {
	HandleEvent(event DomainEvent) error
	GetEventTypes() []string
}

// EventStore defines the interface for event storage
type EventStore interface {
	SaveEvent(event DomainEvent) error
	GetEvents(aggregateID string) ([]DomainEvent, error)
	GetEventsByType(eventType string) ([]DomainEvent, error)
	GetEventsAfter(timestamp time.Time) ([]DomainEvent, error)
}