package router

import (
	"time"

	"github.com/gin-gonic/gin"

	"product-service/internal/handlers"
	"product-service/internal/middleware"
	"product-service/pkg/logger"
)

// Router holds all the dependencies for routing
type Router struct {
	productHandler   *handlers.ProductHandler
	categoryHandler  *handlers.CategoryHandler
	inventoryHandler *handlers.InventoryHandler
	healthHandler    *handlers.HealthHandler
	authMiddleware   *middleware.AuthMiddleware
	loggingMiddleware *middleware.LoggingMiddleware
	rateLimitMiddleware *middleware.RateLimitMiddleware
	logger           *logger.Logger
}

// NewRouter creates a new router instance
func NewRouter(
	productHandler *handlers.ProductHandler,
	categoryHandler *handlers.CategoryHandler,
	inventoryHandler *handlers.InventoryHandler,
	healthHandler *handlers.HealthHandler,
	authMiddleware *middleware.AuthMiddleware,
	loggingMiddleware *middleware.LoggingMiddleware,
	rateLimitMiddleware *middleware.RateLimitMiddleware,
	logger *logger.Logger,
) *Router {
	return &Router{
		productHandler:      productHandler,
		categoryHandler:     categoryHandler,
		inventoryHandler:    inventoryHandler,
		healthHandler:       healthHandler,
		authMiddleware:      authMiddleware,
		loggingMiddleware:   loggingMiddleware,
		rateLimitMiddleware: rateLimitMiddleware,
		logger:              logger,
	}
}

// SetupRoutes configures all routes
func (r *Router) SetupRoutes() *gin.Engine {
	// Set Gin mode
	gin.SetMode(gin.ReleaseMode)

	router := gin.New()

	// Global middleware
	router.Use(r.loggingMiddleware.RequestID())
	router.Use(r.loggingMiddleware.Recovery())
	router.Use(r.loggingMiddleware.RequestLogger())
	router.Use(r.loggingMiddleware.CORS())
	router.Use(r.rateLimitMiddleware.RateLimit())

	// Health check routes (no auth required)
	health := router.Group("/health")
	{
		health.GET("", r.healthHandler.HealthCheck)
		health.GET("/live", r.healthHandler.LivenessCheck)
		health.GET("/ready", r.healthHandler.ReadinessCheck)
	}

	// API routes
	api := router.Group("/api/v1")
	{
		// Public product routes (read-only, optional auth for personalization)
		products := api.Group("/products")
		products.Use(r.authMiddleware.OptionalAuth())
		{
			products.GET("", r.productHandler.ListProducts)
			products.GET("/search", r.productHandler.SearchProducts)
			products.GET("/low-stock", r.productHandler.GetLowStockProducts)
			products.GET("/:id", r.productHandler.GetProduct)
			products.GET("/sku/:sku", r.productHandler.GetProductBySKU)
			products.GET("/category/:categoryId", r.productHandler.GetProductsByCategory)
		}

		// Admin product routes (require authentication and admin role)
		adminProducts := api.Group("/admin/products")
		adminProducts.Use(r.authMiddleware.RequireAuth())
		adminProducts.Use(r.authMiddleware.RequireRole("admin"))
		adminProducts.Use(r.rateLimitMiddleware.UserRateLimit())
		{
			adminProducts.POST("", r.productHandler.CreateProduct)
			adminProducts.PUT("/:id", r.productHandler.UpdateProduct)
			adminProducts.DELETE("/:id", r.productHandler.DeleteProduct)
		}

		// Public category routes (read-only)
		categories := api.Group("/categories")
		categories.Use(r.authMiddleware.OptionalAuth())
		{
			categories.GET("", r.categoryHandler.ListCategories)
			categories.GET("/root", r.categoryHandler.GetRootCategories)
			categories.GET("/tree", r.categoryHandler.GetCategoryTree)
			categories.GET("/search", r.categoryHandler.SearchCategories)
			categories.GET("/:id", r.categoryHandler.GetCategory)
			categories.GET("/slug/:slug", r.categoryHandler.GetCategoryBySlug)
			categories.GET("/:id/children", r.categoryHandler.GetChildCategories)
			categories.GET("/:id/path", r.categoryHandler.GetCategoryPath)
		}

		// Admin category routes (require authentication and admin role)
		adminCategories := api.Group("/admin/categories")
		adminCategories.Use(r.authMiddleware.RequireAuth())
		adminCategories.Use(r.authMiddleware.RequireRole("admin"))
		adminCategories.Use(r.rateLimitMiddleware.UserRateLimit())
		{
			adminCategories.POST("", r.categoryHandler.CreateCategory)
			adminCategories.PUT("/:id", r.categoryHandler.UpdateCategory)
			adminCategories.DELETE("/:id", r.categoryHandler.DeleteCategory)
		}

		// Inventory routes (require authentication)
		inventory := api.Group("/inventory")
		inventory.Use(r.authMiddleware.RequireAuth())
		inventory.Use(r.rateLimitMiddleware.UserRateLimit())
		{
			// Read operations (require inventory_read role)
			inventory.GET("", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.ListInventory)
			inventory.GET("/low-stock", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.GetLowStockItems)
			inventory.GET("/out-of-stock", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.GetOutOfStockItems)
			inventory.GET("/stats", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.GetInventoryStats)
			inventory.GET("/warehouse/:warehouse", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.GetInventoryByWarehouse)
			inventory.GET("/:id", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.GetInventory)
			inventory.GET("/product/:productId", r.authMiddleware.RequireRole("inventory_read"), r.inventoryHandler.GetInventoryByProductID)

			// Write operations (require inventory_write role)
			inventory.POST("", r.authMiddleware.RequireRole("inventory_write"), r.inventoryHandler.CreateInventory)
			inventory.PUT("/:id", r.authMiddleware.RequireRole("inventory_write"), r.inventoryHandler.UpdateInventory)
			inventory.POST("/:id/adjust", r.authMiddleware.RequireRole("inventory_write"), r.inventoryHandler.AdjustInventory)
			inventory.POST("/:id/reserve", r.authMiddleware.RequireRole("inventory_write"), r.inventoryHandler.ReserveInventory)
			inventory.POST("/:id/release", r.authMiddleware.RequireRole("inventory_write"), r.inventoryHandler.ReleaseInventory)
		}
	}

	// Start rate limiter cleanup
	r.rateLimitMiddleware.CleanupExpiredLimiters()

	return router
}