package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Category represents a product category
type Category struct {
	ID          primitive.ObjectID  `json:"id" bson:"_id,omitempty"`
	Name        string              `json:"name" bson:"name" validate:"required,min=1,max=100"`
	Slug        string              `json:"slug" bson:"slug" validate:"required,min=1,max=100"`
	Description string              `json:"description" bson:"description" validate:"max=500"`
	ParentID    *primitive.ObjectID `json:"parent_id" bson:"parent_id,omitempty"`
	Image       string              `json:"image" bson:"image" validate:"omitempty,url"`
	Icon        string              `json:"icon" bson:"icon"`
	SortOrder   int                 `json:"sort_order" bson:"sort_order"`
	IsActive    bool                `json:"is_active" bson:"is_active"`
	Metadata    map[string]string   `json:"metadata" bson:"metadata"`
	CreatedAt   time.Time           `json:"created_at" bson:"created_at"`
	UpdatedAt   time.Time           `json:"updated_at" bson:"updated_at"`
	CreatedBy   string              `json:"created_by" bson:"created_by"`
	UpdatedBy   string              `json:"updated_by" bson:"updated_by"`
}

// CreateCategoryRequest represents the request to create a category
type CreateCategoryRequest struct {
	Name        string            `json:"name" validate:"required,min=1,max=100"`
	Slug        string            `json:"slug" validate:"required,min=1,max=100"`
	Description string            `json:"description" validate:"max=500"`
	ParentID    *string           `json:"parent_id,omitempty"`
	Image       string            `json:"image" validate:"omitempty,url"`
	Icon        string            `json:"icon"`
	SortOrder   int               `json:"sort_order"`
	IsActive    bool              `json:"is_active"`
	Metadata    map[string]string `json:"metadata"`
}

// UpdateCategoryRequest represents the request to update a category
type UpdateCategoryRequest struct {
	Name        *string            `json:"name,omitempty" validate:"omitempty,min=1,max=100"`
	Slug        *string            `json:"slug,omitempty" validate:"omitempty,min=1,max=100"`
	Description *string            `json:"description,omitempty" validate:"omitempty,max=500"`
	ParentID    *string            `json:"parent_id,omitempty"`
	Image       *string            `json:"image,omitempty" validate:"omitempty,url"`
	Icon        *string            `json:"icon,omitempty"`
	SortOrder   *int               `json:"sort_order,omitempty"`
	IsActive    *bool              `json:"is_active,omitempty"`
	Metadata    map[string]string  `json:"metadata,omitempty"`
}

// CategoryFilter represents filters for category queries
type CategoryFilter struct {
	ParentID     *primitive.ObjectID `json:"parent_id,omitempty"`
	IsActive     *bool               `json:"is_active,omitempty"`
	Search       string              `json:"search,omitempty"`
	SearchQuery  string              `json:"search_query,omitempty"`
	CreatedAfter *time.Time          `json:"created_after,omitempty"`
	CreatedBy    string              `json:"created_by,omitempty"`
}

// CategorySort represents sorting options for categories
type CategorySort struct {
	Field string `json:"field" validate:"required,oneof=name sort_order created_at updated_at"`
	Order string `json:"order" validate:"required,oneof=asc desc"`
}

// CategoryResponse represents a category response with additional data
type CategoryResponse struct {
	Category     Category   `json:"category"`
	Parent       *Category  `json:"parent,omitempty"`
	Children     []Category `json:"children,omitempty"`
	ProductCount int64      `json:"product_count"`
}

// CategoryListResponse represents a paginated list of categories
type CategoryListResponse struct {
	Categories []CategoryResponse `json:"categories"`
	Total      int64              `json:"total"`
	Page       int                `json:"page"`
	PageSize   int                `json:"page_size"`
	TotalPages int                `json:"total_pages"`
}

// CategoryTree represents a hierarchical category structure
type CategoryTree struct {
	Category Category       `json:"category"`
	Children []CategoryTree `json:"children,omitempty"`
}

// CategoryTreeResponse represents the response for category tree
type CategoryTreeResponse struct {
	Categories []*CategoryTree `json:"categories"`
}