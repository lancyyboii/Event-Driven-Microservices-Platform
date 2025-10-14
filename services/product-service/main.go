package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"product-service/internal/config"
	"product-service/internal/database"
	"product-service/internal/events"
	"product-service/internal/graphql"
	"product-service/internal/handlers"
	"product-service/internal/middleware"
	"product-service/internal/repository"
	"product-service/internal/services"
	"product-service/pkg/logger"
	"product-service/pkg/tracing"
	"github.com/sirupsen/logrus"
)

func main() {
	// Load environment variables
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using system environment variables")
	}

	// Initialize configuration
	cfg := config.Load()

	// Initialize logger
	logger := logger.NewLogger(cfg.LogLevel, cfg.ServiceName)

	// Initialize tracing
	tracer, closer, err := tracing.InitJaeger(cfg.ServiceName, cfg.JaegerEndpoint)
	if err != nil {
		logger.WithError(err).Fatal("Failed to initialize Jaeger tracer")
	}
	defer closer.Close()

	// Initialize database
	db, err := database.NewMongoDB(cfg.MongoURI, cfg.DatabaseName)
	if err != nil {
		logger.WithError(err).Fatal("Failed to connect to MongoDB")
	}
	defer db.Disconnect()

	// Initialize event publisher
	eventPublisher, err := events.NewKafkaPublisher(cfg.KafkaBrokers, cfg.SchemaRegistryURL)
	if err != nil {
		logger.WithError(err).Fatal("Failed to initialize Kafka publisher")
	}
	defer eventPublisher.Close()

	// Initialize repositories
	productRepo := repository.NewProductRepository(db, logger)
	categoryRepo := repository.NewCategoryRepository(db, logger)
	inventoryRepo := repository.NewInventoryRepository(db, logger)

	// Initialize services
	productService := services.NewProductService(productRepo, eventPublisher, logger, tracer)
	categoryService := services.NewCategoryService(categoryRepo, eventPublisher, logger, tracer)
	inventoryService := services.NewInventoryService(inventoryRepo, eventPublisher, logger, tracer)

	// Initialize handlers
	productHandler := handlers.NewProductHandler(productService, logger)
	categoryHandler := handlers.NewCategoryHandler(categoryService, logger)
	inventoryHandler := handlers.NewInventoryHandler(inventoryService, logger)
	healthHandler := handlers.NewHealthHandler(db, eventPublisher, logger)

	// Initialize GraphQL server
	gqlServer := graphql.NewServer(productService, categoryService, inventoryService, logger)

	// Initialize Gin router
	if cfg.Environment == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	router := gin.New()

	// Middleware
	router.Use(gin.Recovery())
	router.Use(middleware.RequestLogger(logger))
	router.Use(middleware.Tracing(tracer))
	router.Use(middleware.CORS())
	router.Use(gzip.Gzip(gzip.DefaultCompression))

	// CORS configuration
	corsConfig := cors.DefaultConfig()
	corsConfig.AllowOrigins = []string{cfg.CORSOrigin}
	corsConfig.AllowCredentials = true
	corsConfig.AllowHeaders = []string{"Origin", "Content-Length", "Content-Type", "Authorization"}
	router.Use(cors.New(corsConfig))

	// Rate limiting
	router.Use(middleware.RateLimit())

	// Health check routes
	health := router.Group("/health")
	{
		health.GET("", healthHandler.BasicHealth)
		health.GET("/detailed", healthHandler.DetailedHealth)
		health.GET("/ready", healthHandler.Readiness)
		health.GET("/live", healthHandler.Liveness)
	}

	// Metrics endpoint
	router.GET("/metrics", middleware.PrometheusHandler())

	// API routes
	api := router.Group("/api/v1")
	{
		// Product routes
		products := api.Group("/products")
		{
			products.GET("", productHandler.GetProducts)
			products.GET("/:id", productHandler.GetProduct)
			products.POST("", middleware.AuthRequired(), productHandler.CreateProduct)
			products.PUT("/:id", middleware.AuthRequired(), productHandler.UpdateProduct)
			products.DELETE("/:id", middleware.AuthRequired(), productHandler.DeleteProduct)
			products.GET("/:id/inventory", inventoryHandler.GetProductInventory)
			products.PUT("/:id/inventory", middleware.AuthRequired(), inventoryHandler.UpdateInventory)
		}

		// Category routes
		categories := api.Group("/categories")
		{
			categories.GET("", categoryHandler.GetCategories)
			categories.GET("/:id", categoryHandler.GetCategory)
			categories.POST("", middleware.AuthRequired(), categoryHandler.CreateCategory)
			categories.PUT("/:id", middleware.AuthRequired(), categoryHandler.UpdateCategory)
			categories.DELETE("/:id", middleware.AuthRequired(), categoryHandler.DeleteCategory)
			categories.GET("/:id/products", productHandler.GetProductsByCategory)
		}

		// Inventory routes
		inventory := api.Group("/inventory")
		{
			inventory.GET("", middleware.AuthRequired(), inventoryHandler.GetInventory)
			inventory.GET("/:productId", inventoryHandler.GetProductInventory)
			inventory.PUT("/:productId", middleware.AuthRequired(), inventoryHandler.UpdateInventory)
			inventory.POST("/:productId/reserve", middleware.AuthRequired(), inventoryHandler.ReserveInventory)
			inventory.POST("/:productId/release", middleware.AuthRequired(), inventoryHandler.ReleaseInventory)
		}
	}

	// GraphQL endpoint
	router.POST("/graphql", gqlServer.Handler())
	if cfg.Environment != "production" {
		router.GET("/graphql", gqlServer.PlaygroundHandler())
	}

	// Create HTTP server
	server := &http.Server{
		Addr:         fmt.Sprintf(":%s", cfg.Port),
		Handler:      router,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	// Start server in a goroutine
	go func() {
		logger.WithFields(logrus.Fields{
			"port":        cfg.Port,
			"environment": cfg.Environment,
		}).Info("Starting Product Service")

		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.WithError(err).Fatal("Failed to start server")
		}
	}()

	// Wait for interrupt signal to gracefully shutdown the server
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logger.Info("Shutting down Product Service...")

	// Give outstanding requests a deadline for completion
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Shutdown server
	if err := server.Shutdown(ctx); err != nil {
		logger.WithError(err).Fatal("Server forced to shutdown")
	}

	logger.Info("Product Service stopped")
}