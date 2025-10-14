package service

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sirupsen/logrus"

	"product-service/internal/models"
	"product-service/internal/repository"
	"product-service/pkg/events"
	"product-service/pkg/validation"
	sharedevents "github.com/platform/shared-events"
)

// ProductService handles product business logic
type ProductService struct {
	productRepo   *repository.ProductRepository
	categoryRepo  *repository.CategoryRepository
	inventoryRepo *repository.InventoryRepository
	eventPublisher *events.Publisher
	validator     *validation.Validator
	logger        *logrus.Logger
}

// NewProductService creates a new product service
func NewProductService(
	productRepo *repository.ProductRepository,
	categoryRepo *repository.CategoryRepository,
	inventoryRepo *repository.InventoryRepository,
	eventPublisher *events.Publisher,
	validator *validation.Validator,
	logger *logrus.Logger,
) *ProductService {
	return &ProductService{
		productRepo:    productRepo,
		categoryRepo:   categoryRepo,
		inventoryRepo:  inventoryRepo,
		eventPublisher: eventPublisher,
		validator:      validator,
		logger:         logger,
	}
}

// CreateProduct creates a new product
func (s *ProductService) CreateProduct(ctx context.Context, req *models.CreateProductRequest) (*models.Product, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Check if SKU already exists
	existingProduct, err := s.productRepo.GetBySKU(ctx, req.SKU)
	if err != nil {
		return nil, fmt.Errorf("failed to check SKU uniqueness: %w", err)
	}
	if existingProduct != nil {
		return nil, fmt.Errorf("product with SKU %s already exists", req.SKU)
	}

	// Validate category exists
	if req.CategoryID != "" {
		category, err := s.categoryRepo.GetByID(ctx, req.CategoryID)
		if err != nil {
			return nil, fmt.Errorf("failed to validate category: %w", err)
		}
		if category == nil {
			return nil, fmt.Errorf("category not found: %s", req.CategoryID)
		}
	}

	// Create product
	product := &models.Product{
		SKU:         req.SKU,
		Name:        req.Name,
		Description: req.Description,
		CategoryID:  req.CategoryID,
		Price:       req.Price,
		Currency:    req.Currency,
		Images:      req.Images,
		Attributes:  req.Attributes,
		Tags:        req.Tags,
		Weight:      req.Weight,
		Dimensions:  req.Dimensions,
		IsActive:    true,
		IsDigital:   req.IsDigital,
		CreatedBy:   req.CreatedBy,
		UpdatedBy:   req.CreatedBy,
	}

	err = s.productRepo.Create(ctx, product)
	if err != nil {
		return nil, fmt.Errorf("failed to create product: %w", err)
	}

	// Create initial inventory record if not digital
	if !product.IsDigital {
		inventory := &models.Inventory{
			ProductID:       product.ID.Hex(),
			Quantity:        0,
			ReservedQuantity: 0,
			MinStock:        req.MinStock,
			MaxStock:        req.MaxStock,
			ReorderPoint:    req.ReorderPoint,
			ReorderQuantity: req.ReorderQuantity,
			Location:        req.Location,
			Warehouse:       req.Warehouse,
			Supplier:        req.Supplier,
			Cost:            req.Cost,
		}

		err = s.inventoryRepo.Create(ctx, inventory)
		if err != nil {
			s.logger.WithError(err).Error("Failed to create initial inventory record")
		}
	}

	// Publish product created event
	eventData := sharedevents.ProductEventData{
		ProductID:   product.ID.Hex(),
		SKU:         product.SKU,
		Name:        product.Name,
		Description: product.Description,
		CategoryID:  product.CategoryID.Hex(),
		Price:       product.Price,
		Currency:    product.Currency,
		IsActive:    product.IsActive,
		IsDigital:   product.IsDigital,
		CreatedBy:   product.CreatedBy,
		CreatedAt:   product.CreatedAt,
		UpdatedAt:   product.UpdatedAt,
	}

	event := sharedevents.CreateProductEvent(
		sharedevents.ProductCreated,
		"product-service",
		product.ID.Hex(),
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, sharedevents.TOPICS.Products, event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish product created event")
	}

	s.logger.WithFields(logrus.Fields{
		"product_id": product.ID.Hex(),
		"sku":        product.SKU,
		"name":       product.Name,
	}).Info("Product created successfully")

	return product, nil
}

// GetProduct retrieves a product by ID
func (s *ProductService) GetProduct(ctx context.Context, id string) (*models.Product, error) {
	product, err := s.productRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get product: %w", err)
	}

	if product == nil {
		return nil, fmt.Errorf("product not found")
	}

	return product, nil
}

// GetProductBySKU retrieves a product by SKU
func (s *ProductService) GetProductBySKU(ctx context.Context, sku string) (*models.Product, error) {
	product, err := s.productRepo.GetBySKU(ctx, sku)
	if err != nil {
		return nil, fmt.Errorf("failed to get product by SKU: %w", err)
	}

	if product == nil {
		return nil, fmt.Errorf("product not found")
	}

	return product, nil
}

// UpdateProduct updates a product
func (s *ProductService) UpdateProduct(ctx context.Context, id string, req *models.UpdateProductRequest) (*models.Product, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Get existing product
	existingProduct, err := s.productRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get existing product: %w", err)
	}
	if existingProduct == nil {
		return nil, fmt.Errorf("product not found")
	}

	// Check SKU uniqueness if changed
	if req.SKU != "" && req.SKU != existingProduct.SKU {
		skuProduct, err := s.productRepo.GetBySKU(ctx, req.SKU)
		if err != nil {
			return nil, fmt.Errorf("failed to check SKU uniqueness: %w", err)
		}
		if skuProduct != nil {
			return nil, fmt.Errorf("product with SKU %s already exists", req.SKU)
		}
	}

	// Validate category if changed
	if req.CategoryID != "" && req.CategoryID != existingProduct.CategoryID {
		category, err := s.categoryRepo.GetByID(ctx, req.CategoryID)
		if err != nil {
			return nil, fmt.Errorf("failed to validate category: %w", err)
		}
		if category == nil {
			return nil, fmt.Errorf("category not found: %s", req.CategoryID)
		}
	}

	// Update product fields
	updatedProduct := *existingProduct
	if req.SKU != "" {
		updatedProduct.SKU = req.SKU
	}
	if req.Name != "" {
		updatedProduct.Name = req.Name
	}
	if req.Description != "" {
		updatedProduct.Description = req.Description
	}
	if req.CategoryID != "" {
		updatedProduct.CategoryID = req.CategoryID
	}
	if req.Price != nil {
		updatedProduct.Price = *req.Price
	}
	if req.Currency != "" {
		updatedProduct.Currency = req.Currency
	}
	if req.Images != nil {
		updatedProduct.Images = req.Images
	}
	if req.Attributes != nil {
		updatedProduct.Attributes = req.Attributes
	}
	if req.Tags != nil {
		updatedProduct.Tags = req.Tags
	}
	if req.Weight != nil {
		updatedProduct.Weight = req.Weight
	}
	if req.Dimensions != nil {
		updatedProduct.Dimensions = req.Dimensions
	}
	if req.IsActive != nil {
		updatedProduct.IsActive = *req.IsActive
	}
	if req.IsDigital != nil {
		updatedProduct.IsDigital = *req.IsDigital
	}
	updatedProduct.UpdatedBy = req.UpdatedBy

	err = s.productRepo.Update(ctx, id, &updatedProduct)
	if err != nil {
		return nil, fmt.Errorf("failed to update product: %w", err)
	}

	// Publish product updated event
	eventData := sharedevents.ProductEventData{
		ProductID:   updatedProduct.ID.Hex(),
		SKU:         updatedProduct.SKU,
		Name:        updatedProduct.Name,
		Description: updatedProduct.Description,
		CategoryID:  updatedProduct.CategoryID.Hex(),
		Price:       updatedProduct.Price,
		Currency:    updatedProduct.Currency,
		IsActive:    updatedProduct.IsActive,
		IsDigital:   updatedProduct.IsDigital,
		CreatedBy:   updatedProduct.CreatedBy,
		CreatedAt:   updatedProduct.CreatedAt,
		UpdatedAt:   updatedProduct.UpdatedAt,
	}

	event := sharedevents.CreateProductEvent(
		sharedevents.ProductUpdated,
		"product-service",
		updatedProduct.ID.Hex(),
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, sharedevents.TOPICS.Products, event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish product updated event")
	}

	s.logger.WithFields(logrus.Fields{
		"product_id": updatedProduct.ID.Hex(),
		"sku":        updatedProduct.SKU,
		"name":       updatedProduct.Name,
	}).Info("Product updated successfully")

	return &updatedProduct, nil
}

// DeleteProduct deletes a product (soft delete)
func (s *ProductService) DeleteProduct(ctx context.Context, id string, deletedBy string) error {
	// Get existing product
	existingProduct, err := s.productRepo.GetByID(ctx, id)
	if err != nil {
		return fmt.Errorf("failed to get existing product: %w", err)
	}
	if existingProduct == nil {
		return fmt.Errorf("product not found")
	}

	err = s.productRepo.Delete(ctx, id)
	if err != nil {
		return fmt.Errorf("failed to delete product: %w", err)
	}

	// Publish product deleted event
	eventData := sharedevents.ProductEventData{
		ProductID:   existingProduct.ID.Hex(),
		SKU:         existingProduct.SKU,
		Name:        existingProduct.Name,
		Description: existingProduct.Description,
		CategoryID:  existingProduct.CategoryID.Hex(),
		Price:       existingProduct.Price,
		Currency:    existingProduct.Currency,
		IsActive:    existingProduct.IsActive,
		IsDigital:   existingProduct.IsDigital,
		CreatedBy:   existingProduct.CreatedBy,
		CreatedAt:   existingProduct.CreatedAt,
		UpdatedAt:   existingProduct.UpdatedAt,
	}

	event := sharedevents.CreateProductEvent(
		sharedevents.ProductDeleted,
		"product-service",
		existingProduct.ID.Hex(),
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, sharedevents.TOPICS.Products, event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish product deleted event")
	}

	s.logger.WithFields(logrus.Fields{
		"product_id": existingProduct.ID.Hex(),
		"sku":        existingProduct.SKU,
		"name":       existingProduct.Name,
	}).Info("Product deleted successfully")

	return nil
}

// ListProducts retrieves products with filtering, sorting, and pagination
func (s *ProductService) ListProducts(ctx context.Context, filter *models.ProductFilter, sort *models.ProductSort, limit, offset int) (*models.ProductListResponse, error) {
	products, total, err := s.productRepo.List(ctx, filter, sort, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to list products: %w", err)
	}

	return &models.ProductListResponse{
		Products: products,
		Total:    total,
		Limit:    limit,
		Offset:   offset,
	}, nil
}

// SearchProducts performs text search on products
func (s *ProductService) SearchProducts(ctx context.Context, query string, limit, offset int) (*models.ProductListResponse, error) {
	products, total, err := s.productRepo.Search(ctx, query, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to search products: %w", err)
	}

	return &models.ProductListResponse{
		Products: products,
		Total:    total,
		Limit:    limit,
		Offset:   offset,
	}, nil
}

// GetProductsByCategory retrieves products by category
func (s *ProductService) GetProductsByCategory(ctx context.Context, categoryID string, limit, offset int) ([]*models.Product, error) {
	// Validate category exists
	category, err := s.categoryRepo.GetByID(ctx, categoryID)
	if err != nil {
		return nil, fmt.Errorf("failed to validate category: %w", err)
	}
	if category == nil {
		return nil, fmt.Errorf("category not found: %s", categoryID)
	}

	products, err := s.productRepo.GetByCategory(ctx, categoryID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to get products by category: %w", err)
	}

	return products, nil
}

// GetLowStockProducts retrieves products with low stock
func (s *ProductService) GetLowStockProducts(ctx context.Context, threshold int) ([]*models.Product, error) {
	products, err := s.productRepo.GetLowStockProducts(ctx, threshold)
	if err != nil {
		return nil, fmt.Errorf("failed to get low stock products: %w", err)
	}

	return products, nil
}

// generateSKU generates a unique SKU
func (s *ProductService) generateSKU(ctx context.Context, name, categoryID string) (string, error) {
	// Create base SKU from name
	baseSKU := strings.ToUpper(strings.ReplaceAll(name, " ", "-"))
	if len(baseSKU) > 20 {
		baseSKU = baseSKU[:20]
	}

	// Add category prefix if available
	if categoryID != "" {
		category, err := s.categoryRepo.GetByID(ctx, categoryID)
		if err == nil && category != nil {
			categoryPrefix := strings.ToUpper(category.Name[:3])
			baseSKU = categoryPrefix + "-" + baseSKU
		}
	}

	// Check uniqueness and add suffix if needed
	sku := baseSKU
	counter := 1
	for {
		existingProduct, err := s.productRepo.GetBySKU(ctx, sku)
		if err != nil {
			return "", fmt.Errorf("failed to check SKU uniqueness: %w", err)
		}
		if existingProduct == nil {
			break
		}
		sku = fmt.Sprintf("%s-%d", baseSKU, counter)
		counter++
	}

	return sku, nil
}

// getProductChanges compares two products and returns the changes
func (s *ProductService) getProductChanges(old, new *models.Product) map[string]interface{} {
	changes := make(map[string]interface{})

	if old.SKU != new.SKU {
		changes["sku"] = map[string]interface{}{
			"old": old.SKU,
			"new": new.SKU,
		}
	}
	if old.Name != new.Name {
		changes["name"] = map[string]interface{}{
			"old": old.Name,
			"new": new.Name,
		}
	}
	if old.Description != new.Description {
		changes["description"] = map[string]interface{}{
			"old": old.Description,
			"new": new.Description,
		}
	}
	if old.CategoryID != new.CategoryID {
		changes["category_id"] = map[string]interface{}{
			"old": old.CategoryID,
			"new": new.CategoryID,
		}
	}
	if old.Price != new.Price {
		changes["price"] = map[string]interface{}{
			"old": old.Price,
			"new": new.Price,
		}
	}
	if old.Currency != new.Currency {
		changes["currency"] = map[string]interface{}{
			"old": old.Currency,
			"new": new.Currency,
		}
	}
	if old.IsActive != new.IsActive {
		changes["is_active"] = map[string]interface{}{
			"old": old.IsActive,
			"new": new.IsActive,
		}
	}
	if old.IsDigital != new.IsDigital {
		changes["is_digital"] = map[string]interface{}{
			"old": old.IsDigital,
			"new": new.IsDigital,
		}
	}

	return changes
}