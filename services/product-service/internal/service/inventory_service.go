package service

import (
	"context"
	"fmt"
	"time"

	"github.com/sirupsen/logrus"

	"product-service/internal/models"
	"product-service/internal/repository"
	"product-service/pkg/events"
	"product-service/pkg/validation"
)

// InventoryService handles inventory business logic
type InventoryService struct {
	inventoryRepo  *repository.InventoryRepository
	productRepo    *repository.ProductRepository
	eventPublisher *events.Publisher
	validator      *validation.Validator
	logger         *logrus.Logger
}

// NewInventoryService creates a new inventory service
func NewInventoryService(
	inventoryRepo *repository.InventoryRepository,
	productRepo *repository.ProductRepository,
	eventPublisher *events.Publisher,
	validator *validation.Validator,
	logger *logrus.Logger,
) *InventoryService {
	return &InventoryService{
		inventoryRepo:  inventoryRepo,
		productRepo:    productRepo,
		eventPublisher: eventPublisher,
		validator:      validator,
		logger:         logger,
	}
}

// CreateInventory creates a new inventory record
func (s *InventoryService) CreateInventory(ctx context.Context, req *models.CreateInventoryRequest) (*models.Inventory, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Validate product exists
	product, err := s.productRepo.GetByID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to validate product: %w", err)
	}
	if product == nil {
		return nil, fmt.Errorf("product not found: %s", req.ProductID)
	}

	// Check if inventory already exists for this product
	existingInventory, err := s.inventoryRepo.GetByProductID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to check existing inventory: %w", err)
	}
	if existingInventory != nil {
		return nil, fmt.Errorf("inventory already exists for product: %s", req.ProductID)
	}

	// Create inventory
	inventory := &models.Inventory{
		ProductID:       req.ProductID,
		Quantity:        req.Quantity,
		ReservedQuantity: 0,
		MinStock:        req.MinStock,
		MaxStock:        req.MaxStock,
		ReorderPoint:    req.ReorderPoint,
		ReorderQuantity: req.ReorderQuantity,
		Location:        req.Location,
		Warehouse:       req.Warehouse,
		Supplier:        req.Supplier,
		Cost:            req.Cost,
		LastRestocked:   time.Now(),
		CreatedBy:       req.CreatedBy,
		UpdatedBy:       req.CreatedBy,
	}

	err = s.inventoryRepo.Create(ctx, inventory)
	if err != nil {
		return nil, fmt.Errorf("failed to create inventory: %w", err)
	}

	// Publish inventory updated event
	eventData := &models.InventoryUpdatedEventData{
		InventoryID:      inventory.ID.Hex(),
		ProductID:        inventory.ProductID,
		Quantity:         inventory.Quantity,
		ReservedQuantity: inventory.ReservedQuantity,
		AvailableQuantity: inventory.Quantity - inventory.ReservedQuantity,
		MinStock:         inventory.MinStock,
		MaxStock:         inventory.MaxStock,
		ReorderPoint:     inventory.ReorderPoint,
		Location:         inventory.Location,
		Warehouse:        inventory.Warehouse,
		UpdatedBy:        inventory.UpdatedBy,
		UpdatedAt:        inventory.UpdatedAt,
		MovementType:     models.MovementTypeInitial,
		Reason:           "Initial inventory creation",
	}

	event := events.CreateEvent(
		models.InventoryUpdatedEvent,
		"product-service",
		inventory.ProductID,
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "inventory-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish inventory updated event")
	}

	// Check for low stock alert
	if inventory.Quantity <= inventory.ReorderPoint {
		s.publishLowStockAlert(ctx, inventory, product)
	}

	s.logger.WithFields(logrus.Fields{
		"inventory_id": inventory.ID.Hex(),
		"product_id":   inventory.ProductID,
		"quantity":     inventory.Quantity,
	}).Info("Inventory created successfully")

	return inventory, nil
}

// GetInventory retrieves inventory by ID
func (s *InventoryService) GetInventory(ctx context.Context, id string) (*models.Inventory, error) {
	inventory, err := s.inventoryRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory: %w", err)
	}

	if inventory == nil {
		return nil, fmt.Errorf("inventory not found")
	}

	return inventory, nil
}

// GetInventoryByProductID retrieves inventory by product ID
func (s *InventoryService) GetInventoryByProductID(ctx context.Context, productID string) (*models.Inventory, error) {
	// Validate product exists
	product, err := s.productRepo.GetByID(ctx, productID)
	if err != nil {
		return nil, fmt.Errorf("failed to validate product: %w", err)
	}
	if product == nil {
		return nil, fmt.Errorf("product not found: %s", productID)
	}

	inventory, err := s.inventoryRepo.GetByProductID(ctx, productID)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory by product ID: %w", err)
	}

	if inventory == nil {
		return nil, fmt.Errorf("inventory not found for product: %s", productID)
	}

	return inventory, nil
}

// UpdateInventory updates inventory information
func (s *InventoryService) UpdateInventory(ctx context.Context, id string, req *models.UpdateInventoryRequest) (*models.Inventory, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Get existing inventory
	existingInventory, err := s.inventoryRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get existing inventory: %w", err)
	}
	if existingInventory == nil {
		return nil, fmt.Errorf("inventory not found")
	}

	// Update inventory fields
	updatedInventory := *existingInventory
	if req.MinStock != nil {
		updatedInventory.MinStock = *req.MinStock
	}
	if req.MaxStock != nil {
		updatedInventory.MaxStock = *req.MaxStock
	}
	if req.ReorderPoint != nil {
		updatedInventory.ReorderPoint = *req.ReorderPoint
	}
	if req.ReorderQuantity != nil {
		updatedInventory.ReorderQuantity = *req.ReorderQuantity
	}
	if req.Location != "" {
		updatedInventory.Location = req.Location
	}
	if req.Warehouse != "" {
		updatedInventory.Warehouse = req.Warehouse
	}
	if req.Supplier != "" {
		updatedInventory.Supplier = req.Supplier
	}
	if req.Cost != nil {
		updatedInventory.Cost = req.Cost
	}
	updatedInventory.UpdatedBy = req.UpdatedBy

	err = s.inventoryRepo.Update(ctx, id, &updatedInventory)
	if err != nil {
		return nil, fmt.Errorf("failed to update inventory: %w", err)
	}

	s.logger.WithFields(logrus.Fields{
		"inventory_id": updatedInventory.ID.Hex(),
		"product_id":   updatedInventory.ProductID,
	}).Info("Inventory updated successfully")

	return &updatedInventory, nil
}

// AdjustInventory adjusts inventory quantity
func (s *InventoryService) AdjustInventory(ctx context.Context, req *models.AdjustInventoryRequest) (*models.Inventory, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Get existing inventory
	inventory, err := s.inventoryRepo.GetByProductID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory: %w", err)
	}
	if inventory == nil {
		return nil, fmt.Errorf("inventory not found for product: %s", req.ProductID)
	}

	// Get product for event data
	product, err := s.productRepo.GetByID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to get product: %w", err)
	}

	// Calculate new quantity
	newQuantity := inventory.Quantity + req.Adjustment
	if newQuantity < 0 {
		return nil, fmt.Errorf("insufficient inventory: current=%d, adjustment=%d", inventory.Quantity, req.Adjustment)
	}

	// Update inventory
	err = s.inventoryRepo.AdjustQuantity(ctx, req.ProductID, req.Adjustment, req.Reason)
	if err != nil {
		return nil, fmt.Errorf("failed to adjust inventory: %w", err)
	}

	// Get updated inventory
	updatedInventory, err := s.inventoryRepo.GetByProductID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to get updated inventory: %w", err)
	}

	// Determine movement type
	movementType := models.MovementTypeAdjustment
	if req.Adjustment > 0 {
		movementType = models.MovementTypeInbound
	} else if req.Adjustment < 0 {
		movementType = models.MovementTypeOutbound
	}

	// Publish inventory updated event
	eventData := &models.InventoryUpdatedEventData{
		InventoryID:       updatedInventory.ID.Hex(),
		ProductID:         updatedInventory.ProductID,
		Quantity:          updatedInventory.Quantity,
		ReservedQuantity:  updatedInventory.ReservedQuantity,
		AvailableQuantity: updatedInventory.Quantity - updatedInventory.ReservedQuantity,
		MinStock:          updatedInventory.MinStock,
		MaxStock:          updatedInventory.MaxStock,
		ReorderPoint:      updatedInventory.ReorderPoint,
		Location:          updatedInventory.Location,
		Warehouse:         updatedInventory.Warehouse,
		UpdatedBy:         req.UpdatedBy,
		UpdatedAt:         updatedInventory.UpdatedAt,
		MovementType:      movementType,
		Adjustment:        req.Adjustment,
		Reason:            req.Reason,
	}

	event := events.CreateEvent(
		models.InventoryUpdatedEvent,
		"product-service",
		updatedInventory.ProductID,
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "inventory-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish inventory updated event")
	}

	// Check for stock alerts
	if updatedInventory.Quantity <= updatedInventory.ReorderPoint {
		s.publishLowStockAlert(ctx, updatedInventory, product)
	}
	if updatedInventory.Quantity == 0 {
		s.publishOutOfStockAlert(ctx, updatedInventory, product)
	}

	s.logger.WithFields(logrus.Fields{
		"inventory_id": updatedInventory.ID.Hex(),
		"product_id":   updatedInventory.ProductID,
		"adjustment":   req.Adjustment,
		"new_quantity": updatedInventory.Quantity,
		"reason":       req.Reason,
	}).Info("Inventory adjusted successfully")

	return updatedInventory, nil
}

// ReserveInventory reserves inventory for an order
func (s *InventoryService) ReserveInventory(ctx context.Context, req *models.ReserveInventoryRequest) (*models.Inventory, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Get existing inventory
	inventory, err := s.inventoryRepo.GetByProductID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory: %w", err)
	}
	if inventory == nil {
		return nil, fmt.Errorf("inventory not found for product: %s", req.ProductID)
	}

	// Check available quantity
	availableQuantity := inventory.Quantity - inventory.ReservedQuantity
	if availableQuantity < req.Quantity {
		return nil, fmt.Errorf("insufficient available inventory: available=%d, requested=%d", availableQuantity, req.Quantity)
	}

	// Reserve inventory
	err = s.inventoryRepo.ReserveQuantity(ctx, req.ProductID, req.Quantity, req.ReservationID)
	if err != nil {
		return nil, fmt.Errorf("failed to reserve inventory: %w", err)
	}

	// Get updated inventory
	updatedInventory, err := s.inventoryRepo.GetByProductID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to get updated inventory: %w", err)
	}

	// Get product for event data
	product, err := s.productRepo.GetByID(ctx, req.ProductID)
	if err != nil {
		s.logger.WithError(err).Error("Failed to get product for event")
	}

	// Publish inventory reserved event
	eventData := &models.InventoryReservedEventData{
		InventoryID:       updatedInventory.ID.Hex(),
		ProductID:         updatedInventory.ProductID,
		ReservationID:     req.ReservationID,
		Quantity:          req.Quantity,
		ReservedQuantity:  updatedInventory.ReservedQuantity,
		AvailableQuantity: updatedInventory.Quantity - updatedInventory.ReservedQuantity,
		ReservedBy:        req.ReservedBy,
		ReservedAt:        time.Now(),
		Reason:            req.Reason,
	}

	event := events.CreateEvent(
		models.InventoryReservedEvent,
		"product-service",
		updatedInventory.ProductID,
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "inventory-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish inventory reserved event")
	}

	// Check for low stock alert
	if updatedInventory.Quantity-updatedInventory.ReservedQuantity <= updatedInventory.ReorderPoint {
		s.publishLowStockAlert(ctx, updatedInventory, product)
	}

	s.logger.WithFields(logrus.Fields{
		"inventory_id":   updatedInventory.ID.Hex(),
		"product_id":     updatedInventory.ProductID,
		"reservation_id": req.ReservationID,
		"quantity":       req.Quantity,
		"reserved_by":    req.ReservedBy,
	}).Info("Inventory reserved successfully")

	return updatedInventory, nil
}

// ReleaseInventory releases reserved inventory
func (s *InventoryService) ReleaseInventory(ctx context.Context, req *models.ReleaseInventoryRequest) (*models.Inventory, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Release inventory
	err := s.inventoryRepo.ReleaseQuantity(ctx, req.ProductID, req.Quantity, req.ReservationID)
	if err != nil {
		return nil, fmt.Errorf("failed to release inventory: %w", err)
	}

	// Get updated inventory
	updatedInventory, err := s.inventoryRepo.GetByProductID(ctx, req.ProductID)
	if err != nil {
		return nil, fmt.Errorf("failed to get updated inventory: %w", err)
	}

	// Publish inventory released event
	eventData := &models.InventoryReleasedEventData{
		InventoryID:       updatedInventory.ID.Hex(),
		ProductID:         updatedInventory.ProductID,
		ReservationID:     req.ReservationID,
		Quantity:          req.Quantity,
		ReservedQuantity:  updatedInventory.ReservedQuantity,
		AvailableQuantity: updatedInventory.Quantity - updatedInventory.ReservedQuantity,
		ReleasedBy:        req.ReleasedBy,
		ReleasedAt:        time.Now(),
		Reason:            req.Reason,
	}

	event := events.CreateEvent(
		models.InventoryReleasedEvent,
		"product-service",
		updatedInventory.ProductID,
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "inventory-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish inventory released event")
	}

	s.logger.WithFields(logrus.Fields{
		"inventory_id":   updatedInventory.ID.Hex(),
		"product_id":     updatedInventory.ProductID,
		"reservation_id": req.ReservationID,
		"quantity":       req.Quantity,
		"released_by":    req.ReleasedBy,
	}).Info("Inventory released successfully")

	return updatedInventory, nil
}

// ListInventory retrieves inventory with filtering, sorting, and pagination
func (s *InventoryService) ListInventory(ctx context.Context, filter *models.InventoryFilter, sort *models.InventorySort, limit, offset int) (*models.InventoryListResponse, error) {
	inventory, total, err := s.inventoryRepo.List(ctx, filter, sort, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to list inventory: %w", err)
	}

	return &models.InventoryListResponse{
		Inventory: inventory,
		Total:     total,
		Limit:     limit,
		Offset:    offset,
	}, nil
}

// GetLowStockItems retrieves items with low stock
func (s *InventoryService) GetLowStockItems(ctx context.Context, limit, offset int) ([]*models.Inventory, error) {
	inventory, err := s.inventoryRepo.GetLowStockItems(ctx, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to get low stock items: %w", err)
	}

	return inventory, nil
}

// GetOutOfStockItems retrieves items that are out of stock
func (s *InventoryService) GetOutOfStockItems(ctx context.Context, limit, offset int) ([]*models.Inventory, error) {
	inventory, err := s.inventoryRepo.GetOutOfStockItems(ctx, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to get out of stock items: %w", err)
	}

	return inventory, nil
}

// GetInventoryStats retrieves inventory statistics
func (s *InventoryService) GetInventoryStats(ctx context.Context) (*models.InventoryStatsResponse, error) {
	stats, err := s.inventoryRepo.GetInventoryStats(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory stats: %w", err)
	}

	return stats, nil
}

// GetInventoryByWarehouse retrieves inventory by warehouse
func (s *InventoryService) GetInventoryByWarehouse(ctx context.Context, warehouse string, limit, offset int) ([]*models.Inventory, error) {
	inventory, err := s.inventoryRepo.GetInventoryByWarehouse(ctx, warehouse, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory by warehouse: %w", err)
	}

	return inventory, nil
}

// publishLowStockAlert publishes a low stock alert event
func (s *InventoryService) publishLowStockAlert(ctx context.Context, inventory *models.Inventory, product *models.Product) {
	eventData := &models.LowStockAlertEventData{
		InventoryID:       inventory.ID.Hex(),
		ProductID:         inventory.ProductID,
		ProductSKU:        "",
		ProductName:       "",
		CurrentQuantity:   inventory.Quantity,
		ReservedQuantity:  inventory.ReservedQuantity,
		AvailableQuantity: inventory.Quantity - inventory.ReservedQuantity,
		ReorderPoint:      inventory.ReorderPoint,
		ReorderQuantity:   inventory.ReorderQuantity,
		Location:          inventory.Location,
		Warehouse:         inventory.Warehouse,
		Supplier:          inventory.Supplier,
		AlertedAt:         time.Now(),
	}

	if product != nil {
		eventData.ProductSKU = product.SKU
		eventData.ProductName = product.Name
	}

	event := events.CreateEvent(
		models.LowStockAlertEvent,
		"product-service",
		inventory.ProductID,
		eventData,
	)

	err := s.eventPublisher.PublishEvent(ctx, "inventory-alerts", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish low stock alert event")
	}
}

// publishOutOfStockAlert publishes an out of stock alert event
func (s *InventoryService) publishOutOfStockAlert(ctx context.Context, inventory *models.Inventory, product *models.Product) {
	eventData := &models.OutOfStockAlertEventData{
		InventoryID:     inventory.ID.Hex(),
		ProductID:       inventory.ProductID,
		ProductSKU:      "",
		ProductName:     "",
		Location:        inventory.Location,
		Warehouse:       inventory.Warehouse,
		Supplier:        inventory.Supplier,
		ReorderQuantity: inventory.ReorderQuantity,
		AlertedAt:       time.Now(),
	}

	if product != nil {
		eventData.ProductSKU = product.SKU
		eventData.ProductName = product.Name
	}

	event := events.CreateEvent(
		models.OutOfStockAlertEvent,
		"product-service",
		inventory.ProductID,
		eventData,
	)

	err := s.eventPublisher.PublishEvent(ctx, "inventory-alerts", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish out of stock alert event")
	}
}