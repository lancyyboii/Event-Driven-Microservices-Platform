package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// EventType represents the type of event
type EventType string

const (
	// Product events
	ProductCreatedEvent   EventType = "product.created"
	ProductUpdatedEvent   EventType = "product.updated"
	ProductDeletedEvent   EventType = "product.deleted"
	ProductActivatedEvent EventType = "product.activated"
	ProductDeactivatedEvent EventType = "product.deactivated"

	// Category events
	CategoryCreatedEvent   EventType = "category.created"
	CategoryUpdatedEvent   EventType = "category.updated"
	CategoryDeletedEvent   EventType = "category.deleted"

	// Inventory events
	InventoryUpdatedEvent   EventType = "inventory.updated"
	InventoryReservedEvent  EventType = "inventory.reserved"
	InventoryReleasedEvent  EventType = "inventory.released"
	InventoryAdjustedEvent  EventType = "inventory.adjusted"
	LowStockAlertEvent      EventType = "inventory.low_stock_alert"
	OutOfStockAlertEvent    EventType = "inventory.out_of_stock_alert"
)

// DomainEvent represents a domain event
type DomainEvent struct {
	ID            string                 `json:"id"`
	Type          EventType              `json:"type"`
	AggregateID   string                 `json:"aggregate_id"`
	AggregateType string                 `json:"aggregate_type"`
	Version       int                    `json:"version"`
	Data          map[string]interface{} `json:"data"`
	Metadata      EventMetadata          `json:"metadata"`
	Timestamp     time.Time              `json:"timestamp"`
}

// EventMetadata contains metadata about the event
type EventMetadata struct {
	UserID        string            `json:"user_id,omitempty"`
	CorrelationID string            `json:"correlation_id,omitempty"`
	CausationID   string            `json:"causation_id,omitempty"`
	Source        string            `json:"source"`
	Version       string            `json:"version"`
	Headers       map[string]string `json:"headers,omitempty"`
}

// ProductCreatedEventData represents data for product created event
type ProductCreatedEventData struct {
	ProductID   primitive.ObjectID `json:"product_id"`
	SKU         string             `json:"sku"`
	Name        string             `json:"name"`
	Description string             `json:"description"`
	CategoryID  primitive.ObjectID `json:"category_id"`
	Price       float64            `json:"price"`
	Currency    string             `json:"currency"`
	IsActive    bool               `json:"is_active"`
	IsDigital   bool               `json:"is_digital"`
	CreatedBy   string             `json:"created_by"`
	CreatedAt   time.Time          `json:"created_at"`
}

// ProductUpdatedEventData represents data for product updated event
type ProductUpdatedEventData struct {
	ProductID   primitive.ObjectID `json:"product_id"`
	SKU         string             `json:"sku"`
	Name        string             `json:"name"`
	Description string             `json:"description"`
	CategoryID  primitive.ObjectID `json:"category_id"`
	Price       float64            `json:"price"`
	Currency    string             `json:"currency"`
	IsActive    bool               `json:"is_active"`
	IsDigital   bool               `json:"is_digital"`
	UpdatedBy   string             `json:"updated_by"`
	UpdatedAt   time.Time          `json:"updated_at"`
	Changes     map[string]interface{} `json:"changes"`
}

// ProductDeletedEventData represents data for product deleted event
type ProductDeletedEventData struct {
	ProductID primitive.ObjectID `json:"product_id"`
	SKU       string             `json:"sku"`
	Name      string             `json:"name"`
	DeletedBy string             `json:"deleted_by"`
	DeletedAt time.Time          `json:"deleted_at"`
}

// CategoryCreatedEventData represents data for category created event
type CategoryCreatedEventData struct {
	CategoryID  primitive.ObjectID  `json:"category_id"`
	Name        string              `json:"name"`
	Slug        string              `json:"slug"`
	Description string              `json:"description"`
	ParentID    *primitive.ObjectID `json:"parent_id,omitempty"`
	IsActive    bool                `json:"is_active"`
	CreatedBy   string              `json:"created_by"`
	CreatedAt   time.Time           `json:"created_at"`
}

// CategoryUpdatedEventData represents data for category updated event
type CategoryUpdatedEventData struct {
	CategoryID  primitive.ObjectID  `json:"category_id"`
	Name        string              `json:"name"`
	Slug        string              `json:"slug"`
	Description string              `json:"description"`
	ParentID    *primitive.ObjectID `json:"parent_id,omitempty"`
	IsActive    bool                `json:"is_active"`
	UpdatedBy   string              `json:"updated_by"`
	UpdatedAt   time.Time           `json:"updated_at"`
	Changes     map[string]interface{} `json:"changes"`
}

// CategoryDeletedEventData represents data for category deleted event
type CategoryDeletedEventData struct {
	CategoryID primitive.ObjectID `json:"category_id"`
	Name       string             `json:"name"`
	Slug       string             `json:"slug"`
	DeletedBy  string             `json:"deleted_by"`
	DeletedAt  time.Time          `json:"deleted_at"`
}

// InventoryUpdatedEventData represents data for inventory updated event
type InventoryUpdatedEventData struct {
	ProductID        primitive.ObjectID `json:"product_id"`
	SKU              string             `json:"sku"`
	PreviousQuantity int                `json:"previous_quantity"`
	NewQuantity      int                `json:"new_quantity"`
	ReservedQuantity int                `json:"reserved_quantity"`
	AvailableStock   int                `json:"available_stock"`
	Warehouse        string             `json:"warehouse"`
	Location         string             `json:"location"`
	UpdatedBy        string             `json:"updated_by"`
	UpdatedAt        time.Time          `json:"updated_at"`
	Reason           string             `json:"reason"`
}

// InventoryReservedEventData represents data for inventory reserved event
type InventoryReservedEventData struct {
	ProductID        primitive.ObjectID `json:"product_id"`
	SKU              string             `json:"sku"`
	Quantity         int                `json:"quantity"`
	ReservedQuantity int                `json:"reserved_quantity"`
	AvailableStock   int                `json:"available_stock"`
	OrderID          string             `json:"order_id"`
	CustomerID       string             `json:"customer_id"`
	ExpiresAt        *time.Time         `json:"expires_at,omitempty"`
	ReservedAt       time.Time          `json:"reserved_at"`
}

// InventoryReleasedEventData represents data for inventory released event
type InventoryReleasedEventData struct {
	ProductID        primitive.ObjectID `json:"product_id"`
	SKU              string             `json:"sku"`
	Quantity         int                `json:"quantity"`
	ReservedQuantity int                `json:"reserved_quantity"`
	AvailableStock   int                `json:"available_stock"`
	OrderID          string             `json:"order_id"`
	Reason           string             `json:"reason"`
	ReleasedAt       time.Time          `json:"released_at"`
}

// LowStockAlertEventData represents data for low stock alert event
type LowStockAlertEventData struct {
	ProductID       primitive.ObjectID `json:"product_id"`
	SKU             string             `json:"sku"`
	ProductName     string             `json:"product_name"`
	CurrentStock    int                `json:"current_stock"`
	MinStockLevel   int                `json:"min_stock_level"`
	ReorderPoint    int                `json:"reorder_point"`
	ReorderQuantity int                `json:"reorder_quantity"`
	Warehouse       string             `json:"warehouse"`
	Location        string             `json:"location"`
	AlertedAt       time.Time          `json:"alerted_at"`
}

// OutOfStockAlertEventData represents data for out of stock alert event
type OutOfStockAlertEventData struct {
	ProductID       primitive.ObjectID `json:"product_id"`
	SKU             string             `json:"sku"`
	ProductName     string             `json:"product_name"`
	ReorderQuantity int                `json:"reorder_quantity"`
	Warehouse       string             `json:"warehouse"`
	Location        string             `json:"location"`
	AlertedAt       time.Time          `json:"alerted_at"`
}