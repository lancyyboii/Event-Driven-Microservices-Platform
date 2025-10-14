package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Inventory represents product inventory information
type Inventory struct {
	ID               primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	ProductID        primitive.ObjectID `json:"product_id" bson:"product_id" validate:"required"`
	Quantity         int                `json:"quantity" bson:"quantity" validate:"min=0"`
	ReservedQuantity int                `json:"reserved_quantity" bson:"reserved_quantity" validate:"min=0"`
	MinStockLevel    int                `json:"min_stock_level" bson:"min_stock_level" validate:"min=0"`
	MaxStockLevel    int                `json:"max_stock_level" bson:"max_stock_level" validate:"min=0"`
	ReorderPoint     int                `json:"reorder_point" bson:"reorder_point" validate:"min=0"`
	ReorderQuantity  int                `json:"reorder_quantity" bson:"reorder_quantity" validate:"min=0"`
	Location         string             `json:"location" bson:"location"`
	Warehouse        string             `json:"warehouse" bson:"warehouse"`
	Supplier         string             `json:"supplier" bson:"supplier"`
	Cost             float64            `json:"cost" bson:"cost" validate:"min=0"`
	LastRestocked    *time.Time         `json:"last_restocked" bson:"last_restocked,omitempty"`
	CreatedAt        time.Time          `json:"created_at" bson:"created_at"`
	UpdatedAt        time.Time          `json:"updated_at" bson:"updated_at"`
	UpdatedBy        string             `json:"updated_by" bson:"updated_by"`
}

// CreateInventoryRequest represents the request to create inventory
type CreateInventoryRequest struct {
	ProductID       string  `json:"product_id" validate:"required"`
	Quantity        int     `json:"quantity" validate:"min=0"`
	MinStockLevel   int     `json:"min_stock_level" validate:"min=0"`
	MaxStockLevel   int     `json:"max_stock_level" validate:"min=0"`
	ReorderPoint    int     `json:"reorder_point" validate:"min=0"`
	ReorderQuantity int     `json:"reorder_quantity" validate:"min=0"`
	Location        string  `json:"location"`
	Warehouse       string  `json:"warehouse"`
	Supplier        string  `json:"supplier"`
	Cost            float64 `json:"cost" validate:"min=0"`
	CreatedBy       string  `json:"created_by" validate:"required"`
}

// UpdateInventoryRequest represents the request to update inventory
type UpdateInventoryRequest struct {
	Quantity        *int     `json:"quantity,omitempty" validate:"omitempty,min=0"`
	MinStockLevel   *int     `json:"min_stock_level,omitempty" validate:"omitempty,min=0"`
	MaxStockLevel   *int     `json:"max_stock_level,omitempty" validate:"omitempty,min=0"`
	ReorderPoint    *int     `json:"reorder_point,omitempty" validate:"omitempty,min=0"`
	ReorderQuantity *int     `json:"reorder_quantity,omitempty" validate:"omitempty,min=0"`
	Location        *string  `json:"location,omitempty"`
	Warehouse       *string  `json:"warehouse,omitempty"`
	Supplier        *string  `json:"supplier,omitempty"`
	Cost            *float64 `json:"cost,omitempty" validate:"omitempty,min=0"`
	UpdatedBy       *string  `json:"updated_by,omitempty"`
}

// InventoryAdjustmentRequest represents a request to adjust inventory
type InventoryAdjustmentRequest struct {
	Quantity  int    `json:"quantity" validate:"required"`
	Reason    string `json:"reason" validate:"required,min=1,max=200"`
	Notes     string `json:"notes" validate:"max=500"`
	UpdatedBy string `json:"updated_by" validate:"required"`
}

// ReserveInventoryRequest represents a request to reserve inventory
type ReserveInventoryRequest struct {
	Quantity  int    `json:"quantity" validate:"required,min=1"`
	OrderID   string `json:"order_id" validate:"required"`
	CustomerID string `json:"customer_id" validate:"required"`
	ExpiresAt *time.Time `json:"expires_at,omitempty"`
}

// ReleaseInventoryRequest represents a request to release reserved inventory
type ReleaseInventoryRequest struct {
	Quantity int    `json:"quantity" validate:"required,min=1"`
	OrderID  string `json:"order_id" validate:"required"`
	Reason   string `json:"reason" validate:"required,min=1,max=200"`
}

// InventoryMovement represents an inventory movement record
type InventoryMovement struct {
	ID          primitive.ObjectID    `json:"id" bson:"_id,omitempty"`
	ProductID   primitive.ObjectID    `json:"product_id" bson:"product_id"`
	Type        InventoryMovementType `json:"type" bson:"type"`
	Quantity    int                   `json:"quantity" bson:"quantity"`
	PrevQuantity int                  `json:"prev_quantity" bson:"prev_quantity"`
	NewQuantity  int                  `json:"new_quantity" bson:"new_quantity"`
	Reason      string                `json:"reason" bson:"reason"`
	Notes       string                `json:"notes" bson:"notes"`
	OrderID     string                `json:"order_id" bson:"order_id"`
	CustomerID  string                `json:"customer_id" bson:"customer_id"`
	CreatedAt   time.Time             `json:"created_at" bson:"created_at"`
	CreatedBy   string                `json:"created_by" bson:"created_by"`
}

// InventoryMovementType represents the type of inventory movement
type InventoryMovementType string

const (
	MovementTypeInbound    InventoryMovementType = "inbound"
	MovementTypeOutbound   InventoryMovementType = "outbound"
	MovementTypeReserved   InventoryMovementType = "reserved"
	MovementTypeReleased   InventoryMovementType = "released"
	MovementTypeAdjustment InventoryMovementType = "adjustment"
	MovementTypeTransfer   InventoryMovementType = "transfer"
)

// InventoryFilter represents filters for inventory queries
type InventoryFilter struct {
	ProductID        *primitive.ObjectID `json:"product_id,omitempty"`
	Warehouse        string              `json:"warehouse,omitempty"`
	Location         string              `json:"location,omitempty"`
	Supplier         string              `json:"supplier,omitempty"`
	LowStock         bool                `json:"low_stock,omitempty"`
	OutOfStock       bool                `json:"out_of_stock,omitempty"`
	MinQuantity      *int                `json:"min_quantity,omitempty"`
	MaxQuantity      *int                `json:"max_quantity,omitempty"`
	UpdatedAfter     *time.Time          `json:"updated_after,omitempty"`
}

// InventorySort represents sorting options for inventory
type InventorySort struct {
	Field string `json:"field" validate:"required,oneof=quantity reserved_quantity updated_at"`
	Order string `json:"order" validate:"required,oneof=asc desc"`
}

// InventoryResponse represents an inventory response with additional data
type InventoryResponse struct {
	Inventory       Inventory `json:"inventory"`
	Product         *Product  `json:"product,omitempty"`
	AvailableStock  int       `json:"available_stock"`
	IsLowStock      bool      `json:"is_low_stock"`
	IsOutOfStock    bool      `json:"is_out_of_stock"`
	NeedsReorder    bool      `json:"needs_reorder"`
}

// InventoryListResponse represents a paginated list of inventory
type InventoryListResponse struct {
	Inventory  []InventoryResponse `json:"inventory"`
	Total      int64               `json:"total"`
	Page       int                 `json:"page"`
	PageSize   int                 `json:"page_size"`
	TotalPages int                 `json:"total_pages"`
}

// InventoryStats represents inventory statistics
type InventoryStats struct {
	TotalProducts     int64   `json:"total_products"`
	TotalQuantity     int     `json:"total_quantity"`
	TotalReserved     int     `json:"total_reserved"`
	TotalAvailable    int     `json:"total_available"`
	LowStockCount     int64   `json:"low_stock_count"`
	OutOfStockCount   int64   `json:"out_of_stock_count"`
	TotalValue        float64 `json:"total_value"`
	AverageStockLevel float64 `json:"average_stock_level"`
}