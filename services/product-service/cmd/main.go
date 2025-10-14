package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"product-service/internal/config"
	"product-service/internal/database"
	"product-service/internal/handlers"
	"product-service/internal/middleware"
	"product-service/internal/repository"
	"product-service/internal/router"
	"product-service/internal/service"
	"product-service/pkg/events"
	"product-service/pkg/logger"
	"product-service/pkg/tracing"
	"product-service/pkg/validation"
)

func main() {
	// Load configuration
	cfg, err := config.LoadConfig()
	if err != nil {
		fmt.Printf("Failed to load configuration: %v\n", err)
		os.Exit(1)
	}

	// Initialize logger
	log := logger.NewLogger(cfg.Logging.Level, cfg.Logging.Format)
	log.Info("Starting Product Service")

	// Initialize tracer
	tracer, closer, err := tracing.NewTracer(cfg.Tracing.ServiceName, cfg.Tracing.JaegerURL, cfg.Tracing.SampleRate)
	if err != nil {
		log.WithError(err).Fatal("Failed to initialize tracer")
	}
	defer closer.Close()

	// Initialize validator
	validator := validation.NewValidator()

	// Initialize database
	db, err := database.NewMongoDB(cfg.Database.URI, cfg.Database.Database, cfg.Database.ConnectTimeout)
	if err != nil {
		log.WithError(err).Fatal("Failed to connect to database")
	}
	defer db.Close()

	// Initialize event publisher
	publisher, err := events.NewPublisher(cfg.Kafka.Brokers, cfg.Kafka.ClientID, cfg.Kafka.Topic)
	if err != nil {
		log.WithError(err).Fatal("Failed to initialize event publisher")
	}
	defer publisher.Close()

	// Initialize repositories
	productRepo := repository.NewProductRepository(db, log)
	categoryRepo := repository.NewCategoryRepository(db, log)
	inventoryRepo := repository.NewInventoryRepository(db, log)

	// Initialize services
	productService := service.NewProductService(productRepo, categoryRepo, inventoryRepo, publisher, validator, tracer, log)
	categoryService := service.NewCategoryService(categoryRepo, productRepo, publisher, validator, tracer, log)
	inventoryService := service.NewInventoryService(inventoryRepo, productRepo, publisher, validator, tracer, log)

	// Initialize handlers
	productHandler := handlers.NewProductHandler(productService, validator, log)
	categoryHandler := handlers.NewCategoryHandler(categoryService, validator, log)
	inventoryHandler := handlers.NewInventoryHandler(inventoryService, validator, log)
	healthHandler := handlers.NewHealthHandler(db, log)

	// Initialize middleware
	authMiddleware := middleware.NewAuthMiddleware(cfg.JWT.Secret, log)
	loggingMiddleware := middleware.NewLoggingMiddleware(log)
	rateLimitMiddleware := middleware.NewRateLimitMiddleware(
		cfg.Server.RateLimit.MaxTokens,
		cfg.Server.RateLimit.RefillRate,
		log,
	)

	// Initialize router
	r := router.NewRouter(
		productHandler,
		categoryHandler,
		inventoryHandler,
		healthHandler,
		authMiddleware,
		loggingMiddleware,
		rateLimitMiddleware,
		log,
	)

	// Setup routes
	engine := r.SetupRoutes()

	// Create HTTP server
	server := &http.Server{
		Addr:         fmt.Sprintf("%s:%s", cfg.Server.Host, cfg.Server.Port),
		Handler:      engine,
		ReadTimeout:  cfg.Server.ReadTimeout,
		WriteTimeout: cfg.Server.WriteTimeout,
		IdleTimeout:  cfg.Server.IdleTimeout,
	}

	// Start server in a goroutine
	go func() {
		log.WithField("address", server.Addr).Info("Starting HTTP server")
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.WithError(err).Fatal("Failed to start server")
		}
	}()

	// Wait for interrupt signal to gracefully shutdown the server
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Info("Shutting down server...")

	// Create a deadline for shutdown
	ctx, cancel := context.WithTimeout(context.Background(), cfg.Server.ShutdownTimeout)
	defer cancel()

	// Attempt graceful shutdown
	if err := server.Shutdown(ctx); err != nil {
		log.WithError(err).Error("Server forced to shutdown")
	} else {
		log.Info("Server shutdown complete")
	}
}