package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"

	"product-service/internal/models"
	"product-service/internal/service"
	"product-service/pkg/logger"
)

// InventoryHandler handles inventory HTTP requests
type InventoryHandler struct {
	inventoryService *service.InventoryService
	logger           *logger.Logger
}

// NewInventoryHandler creates a new inventory handler
func NewInventoryHandler(inventoryService *service.InventoryService, logger *logger.Logger) *InventoryHandler {
	return &InventoryHandler{
		inventoryService: inventoryService,
		logger:           logger,
	}
}

// CreateInventory handles POST /inventory
func (h *InventoryHandler) CreateInventory(c *gin.Context) {
	var req models.CreateInventoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.logger.WithError(err).Error("Failed to bind request")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Get user ID from context (set by auth middleware)
	userID, exists := c.Get("user_id")
	if exists {
		req.CreatedBy = userID.(string)
	}

	inventory, err := h.inventoryService.CreateInventory(c.Request.Context(), &req)
	if err != nil {
		h.logger.WithError(err).Error("Failed to create inventory")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.logger.WithFields(logrus.Fields{
		"inventory_id": inventory.ID.Hex(),
		"product_id":   inventory.ProductID,
		"quantity":     inventory.Quantity,
	}).Info("Inventory created via API")

	c.JSON(http.StatusCreated, gin.H{"data": inventory})
}

// GetInventory handles GET /inventory/:id
func (h *InventoryHandler) GetInventory(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Inventory ID is required"})
		return
	}

	inventory, err := h.inventoryService.GetInventory(c.Request.Context(), id)
	if err != nil {
		h.logger.WithError(err).WithField("inventory_id", id).Error("Failed to get inventory")
		c.JSON(http.StatusNotFound, gin.H{"error": "Inventory not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// GetInventoryByProductID handles GET /inventory/product/:productId
func (h *InventoryHandler) GetInventoryByProductID(c *gin.Context) {
	productID := c.Param("productId")
	if productID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Product ID is required"})
		return
	}

	inventory, err := h.inventoryService.GetInventoryByProductID(c.Request.Context(), productID)
	if err != nil {
		h.logger.WithError(err).WithField("product_id", productID).Error("Failed to get inventory by product ID")
		c.JSON(http.StatusNotFound, gin.H{"error": "Inventory not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// UpdateInventory handles PUT /inventory/:id
func (h *InventoryHandler) UpdateInventory(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Inventory ID is required"})
		return
	}

	var req models.UpdateInventoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.logger.WithError(err).Error("Failed to bind request")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Get user ID from context (set by auth middleware)
	userID, exists := c.Get("user_id")
	if exists {
		req.UpdatedBy = userID.(string)
	}

	inventory, err := h.inventoryService.UpdateInventory(c.Request.Context(), id, &req)
	if err != nil {
		h.logger.WithError(err).WithField("inventory_id", id).Error("Failed to update inventory")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.logger.WithFields(logrus.Fields{
		"inventory_id": inventory.ID.Hex(),
		"product_id":   inventory.ProductID,
	}).Info("Inventory updated via API")

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// AdjustInventory handles POST /inventory/adjust
func (h *InventoryHandler) AdjustInventory(c *gin.Context) {
	var req models.AdjustInventoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.logger.WithError(err).Error("Failed to bind request")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Get user ID from context (set by auth middleware)
	userID, exists := c.Get("user_id")
	if exists {
		req.UpdatedBy = userID.(string)
	}

	inventory, err := h.inventoryService.AdjustInventory(c.Request.Context(), &req)
	if err != nil {
		h.logger.WithError(err).WithField("product_id", req.ProductID).Error("Failed to adjust inventory")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.logger.WithFields(logrus.Fields{
		"inventory_id": inventory.ID.Hex(),
		"product_id":   inventory.ProductID,
		"adjustment":   req.Adjustment,
		"new_quantity": inventory.Quantity,
		"reason":       req.Reason,
	}).Info("Inventory adjusted via API")

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// ReserveInventory handles POST /inventory/reserve
func (h *InventoryHandler) ReserveInventory(c *gin.Context) {
	var req models.ReserveInventoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.logger.WithError(err).Error("Failed to bind request")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Get user ID from context (set by auth middleware)
	userID, exists := c.Get("user_id")
	if exists {
		req.ReservedBy = userID.(string)
	}

	inventory, err := h.inventoryService.ReserveInventory(c.Request.Context(), &req)
	if err != nil {
		h.logger.WithError(err).WithFields(logrus.Fields{
			"product_id":     req.ProductID,
			"quantity":       req.Quantity,
			"reservation_id": req.ReservationID,
		}).Error("Failed to reserve inventory")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.logger.WithFields(logrus.Fields{
		"inventory_id":   inventory.ID.Hex(),
		"product_id":     inventory.ProductID,
		"quantity":       req.Quantity,
		"reservation_id": req.ReservationID,
		"reserved_by":    req.ReservedBy,
	}).Info("Inventory reserved via API")

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// ReleaseInventory handles POST /inventory/release
func (h *InventoryHandler) ReleaseInventory(c *gin.Context) {
	var req models.ReleaseInventoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		h.logger.WithError(err).Error("Failed to bind request")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Get user ID from context (set by auth middleware)
	userID, exists := c.Get("user_id")
	if exists {
		req.ReleasedBy = userID.(string)
	}

	inventory, err := h.inventoryService.ReleaseInventory(c.Request.Context(), &req)
	if err != nil {
		h.logger.WithError(err).WithFields(logrus.Fields{
			"product_id":     req.ProductID,
			"quantity":       req.Quantity,
			"reservation_id": req.ReservationID,
		}).Error("Failed to release inventory")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.logger.WithFields(logrus.Fields{
		"inventory_id":   inventory.ID.Hex(),
		"product_id":     inventory.ProductID,
		"quantity":       req.Quantity,
		"reservation_id": req.ReservationID,
		"released_by":    req.ReleasedBy,
	}).Info("Inventory released via API")

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// ListInventory handles GET /inventory
func (h *InventoryHandler) ListInventory(c *gin.Context) {
	// Parse query parameters
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	// Build filter
	filter := &models.InventoryFilter{}
	if productID := c.Query("product_id"); productID != "" {
		filter.ProductID = productID
	}
	if warehouse := c.Query("warehouse"); warehouse != "" {
		filter.Warehouse = warehouse
	}
	if location := c.Query("location"); location != "" {
		filter.Location = location
	}
	if supplier := c.Query("supplier"); supplier != "" {
		filter.Supplier = supplier
	}
	if lowStock := c.Query("low_stock"); lowStock == "true" {
		filter.LowStock = true
	}
	if outOfStock := c.Query("out_of_stock"); outOfStock == "true" {
		filter.OutOfStock = true
	}
	if minQuantity := c.Query("min_quantity"); minQuantity != "" {
		if qty, err := strconv.Atoi(minQuantity); err == nil {
			filter.MinQuantity = &qty
		}
	}
	if maxQuantity := c.Query("max_quantity"); maxQuantity != "" {
		if qty, err := strconv.Atoi(maxQuantity); err == nil {
			filter.MaxQuantity = &qty
		}
	}

	// Build sort
	sort := &models.InventorySort{}
	if sortBy := c.Query("sort_by"); sortBy != "" {
		sort.Field = sortBy
		sort.Order = c.DefaultQuery("sort_order", "asc")
	}

	response, err := h.inventoryService.ListInventory(c.Request.Context(), filter, sort, limit, offset)
	if err != nil {
		h.logger.WithError(err).Error("Failed to list inventory")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": response})
}

// GetLowStockItems handles GET /inventory/low-stock
func (h *InventoryHandler) GetLowStockItems(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	inventory, err := h.inventoryService.GetLowStockItems(c.Request.Context(), limit, offset)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get low stock items")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// GetOutOfStockItems handles GET /inventory/out-of-stock
func (h *InventoryHandler) GetOutOfStockItems(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	inventory, err := h.inventoryService.GetOutOfStockItems(c.Request.Context(), limit, offset)
	if err != nil {
		h.logger.WithError(err).Error("Failed to get out of stock items")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}

// GetInventoryStats handles GET /inventory/stats
func (h *InventoryHandler) GetInventoryStats(c *gin.Context) {
	stats, err := h.inventoryService.GetInventoryStats(c.Request.Context())
	if err != nil {
		h.logger.WithError(err).Error("Failed to get inventory stats")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": stats})
}

// GetInventoryByWarehouse handles GET /inventory/warehouse/:warehouse
func (h *InventoryHandler) GetInventoryByWarehouse(c *gin.Context) {
	warehouse := c.Param("warehouse")
	if warehouse == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Warehouse is required"})
		return
	}

	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	inventory, err := h.inventoryService.GetInventoryByWarehouse(c.Request.Context(), warehouse, limit, offset)
	if err != nil {
		h.logger.WithError(err).WithField("warehouse", warehouse).Error("Failed to get inventory by warehouse")
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": inventory})
}