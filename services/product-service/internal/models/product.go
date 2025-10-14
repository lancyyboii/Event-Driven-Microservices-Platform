package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Product represents a product in the catalog
type Product struct {
	ID          primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	SKU         string             `json:"sku" bson:"sku" validate:"required,min=3,max=50"`
	Name        string             `json:"name" bson:"name" validate:"required,min=1,max=200"`
	Description string             `json:"description" bson:"description" validate:"max=2000"`
	CategoryID  primitive.ObjectID `json:"category_id" bson:"category_id" validate:"required"`
	Price       float64            `json:"price" bson:"price" validate:"required,min=0"`
	Currency    string             `json:"currency" bson:"currency" validate:"required,len=3"`
	Images      []ProductImage     `json:"images" bson:"images"`
	Attributes  map[string]string  `json:"attributes" bson:"attributes"`
	Tags        []string           `json:"tags" bson:"tags"`
	Weight      float64            `json:"weight" bson:"weight" validate:"min=0"`
	Dimensions  ProductDimensions  `json:"dimensions" bson:"dimensions"`
	IsActive    bool               `json:"is_active" bson:"is_active"`
	IsDigital   bool               `json:"is_digital" bson:"is_digital"`
	CreatedAt   time.Time          `json:"created_at" bson:"created_at"`
	UpdatedAt   time.Time          `json:"updated_at" bson:"updated_at"`
	CreatedBy   string             `json:"created_by" bson:"created_by"`
	UpdatedBy   string             `json:"updated_by" bson:"updated_by"`
}

// ProductImage represents a product image
type ProductImage struct {
	URL         string `json:"url" bson:"url" validate:"required,url"`
	AltText     string `json:"alt_text" bson:"alt_text"`
	IsPrimary   bool   `json:"is_primary" bson:"is_primary"`
	SortOrder   int    `json:"sort_order" bson:"sort_order"`
}

// ProductDimensions represents product physical dimensions
type ProductDimensions struct {
	Length float64 `json:"length" bson:"length" validate:"min=0"`
	Width  float64 `json:"width" bson:"width" validate:"min=0"`
	Height float64 `json:"height" bson:"height" validate:"min=0"`
	Unit   string  `json:"unit" bson:"unit" validate:"required"`
}

// CreateProductRequest represents the request to create a product
type CreateProductRequest struct {
	SKU         string                 `json:"sku" validate:"required,min=3,max=50"`
	Name        string                 `json:"name" validate:"required,min=1,max=200"`
	Description string                 `json:"description" validate:"max=2000"`
	CategoryID  string                 `json:"category_id" validate:"required"`
	Price       float64                `json:"price" validate:"required,min=0"`
	Currency    string                 `json:"currency" validate:"required,len=3"`
	Images      []ProductImageRequest  `json:"images"`
	Attributes  map[string]string      `json:"attributes"`
	Tags        []string               `json:"tags"`
	Weight      float64                `json:"weight" validate:"min=0"`
	Dimensions  ProductDimensionsRequest `json:"dimensions"`
	IsActive    bool                   `json:"is_active"`
	IsDigital   bool                   `json:"is_digital"`
	CreatedBy   string                 `json:"created_by" validate:"required"`
}

// ProductImageRequest represents a product image in requests
type ProductImageRequest struct {
	URL       string `json:"url" validate:"required,url"`
	AltText   string `json:"alt_text"`
	IsPrimary bool   `json:"is_primary"`
	SortOrder int    `json:"sort_order"`
}

// ProductDimensionsRequest represents product dimensions in requests
type ProductDimensionsRequest struct {
	Length float64 `json:"length" validate:"min=0"`
	Width  float64 `json:"width" validate:"min=0"`
	Height float64 `json:"height" validate:"min=0"`
	Unit   string  `json:"unit" validate:"required"`
}

// UpdateProductRequest represents the request to update a product
type UpdateProductRequest struct {
	Name        *string                   `json:"name,omitempty" validate:"omitempty,min=1,max=200"`
	Description *string                   `json:"description,omitempty" validate:"omitempty,max=2000"`
	CategoryID  *string                   `json:"category_id,omitempty"`
	Price       *float64                  `json:"price,omitempty" validate:"omitempty,min=0"`
	Currency    *string                   `json:"currency,omitempty" validate:"omitempty,len=3"`
	Images      []ProductImageRequest     `json:"images,omitempty"`
	Attributes  map[string]string         `json:"attributes,omitempty"`
	Tags        []string                  `json:"tags,omitempty"`
	Weight      *float64                  `json:"weight,omitempty" validate:"omitempty,min=0"`
	Dimensions  *ProductDimensionsRequest `json:"dimensions,omitempty"`
	IsActive    *bool                     `json:"is_active,omitempty"`
	IsDigital   *bool                     `json:"is_digital,omitempty"`
	UpdatedBy   *string                   `json:"updated_by,omitempty"`
}

// ProductFilter represents filters for product queries
type ProductFilter struct {
	CategoryID    *primitive.ObjectID `json:"category_id,omitempty"`
	IsActive      *bool               `json:"is_active,omitempty"`
	IsDigital     *bool               `json:"is_digital,omitempty"`
	MinPrice      *float64            `json:"min_price,omitempty"`
	MaxPrice      *float64            `json:"max_price,omitempty"`
	Currency      string              `json:"currency,omitempty"`
	Tags          []string            `json:"tags,omitempty"`
	Search        string              `json:"search,omitempty"`
	SearchQuery   string              `json:"search_query,omitempty"`
	CreatedAfter  *time.Time          `json:"created_after,omitempty"`
	CreatedBefore *time.Time          `json:"created_before,omitempty"`
	CreatedBy     string              `json:"created_by,omitempty"`
}

// ProductSort represents sorting options for products
type ProductSort struct {
	Field string `json:"field" validate:"required,oneof=name price created_at updated_at"`
	Order string `json:"order" validate:"required,oneof=asc desc"`
}

// ProductResponse represents a product response with additional data
type ProductResponse struct {
	Product   Product   `json:"product"`
	Category  *Category `json:"category,omitempty"`
	Inventory *Inventory `json:"inventory,omitempty"`
}

// ProductListResponse represents a paginated list of products
type ProductListResponse struct {
	Products   []ProductResponse `json:"products"`
	Total      int64             `json:"total"`
	Page       int               `json:"page"`
	PageSize   int               `json:"page_size"`
	TotalPages int               `json:"total_pages"`
}