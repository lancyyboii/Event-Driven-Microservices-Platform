package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"github.com/payment-service/internal/config"
	"github.com/payment-service/internal/database"
	"github.com/payment-service/internal/events"
	"github.com/payment-service/internal/handlers"
	"github.com/payment-service/internal/middleware"
	"github.com/payment-service/internal/repository"
	"github.com/payment-service/internal/service"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

func main() {
	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		logrus.Fatalf("Failed to load configuration: %v", err)
	}

	// Setup logger
	setupLogger(cfg)

	logrus.WithFields(logrus.Fields{
		"service": "payment-service",
		"version": "1.0.0",
		"env":     cfg.Environment,
		"port":    cfg.Port,
	}).Info("Starting Payment Service")

	// Initialize database
	db, err := database.Initialize(cfg)
	if err != nil {
		logrus.Fatalf("Failed to initialize database: %v", err)
	}

	// Run database migrations
	if err := database.Migrate(db); err != nil {
		logrus.Fatalf("Failed to run database migrations: %v", err)
	}

	// Initialize repositories
	paymentRepo := repository.NewPaymentRepository(db)
	transactionRepo := repository.NewTransactionRepository(db)

	// Initialize event publisher
	eventPublisher, err := events.NewEventPublisher(cfg)
	if err != nil {
		logrus.Fatalf("Failed to create event publisher: %v", err)
	}
	defer eventPublisher.Close()

	// Initialize services
	paymentService := service.NewPaymentService(paymentRepo, transactionRepo, eventPublisher, cfg)

	// Initialize event subscriber
	eventSubscriber, err := events.NewEventSubscriber(cfg, paymentService)
	if err != nil {
		logrus.Fatalf("Failed to create event subscriber: %v", err)
	}
	defer eventSubscriber.Close()

	// Start event subscription
	ctx := context.Background()
	if err := eventSubscriber.Subscribe(ctx); err != nil {
		logrus.Fatalf("Failed to subscribe to events: %v", err)
	}

	// Setup Gin router
	if cfg.Environment == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	router := gin.New()

	// Setup middleware
	router.Use(middleware.Logger())
	router.Use(middleware.Recovery())
	router.Use(middleware.CORS(cfg))
	router.Use(middleware.RequestID())

	if cfg.RateLimitEnabled {
		router.Use(middleware.RateLimit(cfg))
	}

	// Setup routes
	handlers.SetupRoutes(router, paymentService, cfg)

	// Create HTTP server
	server := &http.Server{
		Addr:         fmt.Sprintf(":%d", cfg.Port),
		Handler:      router,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	// Start server in a goroutine
	go func() {
		logrus.WithField("port", cfg.Port).Info("Starting HTTP server")
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logrus.Fatalf("Failed to start server: %v", err)
		}
	}()

	// Wait for interrupt signal to gracefully shutdown the server
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logrus.Info("Shutting down server...")

	// Give outstanding requests 30 seconds to complete
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Shutdown HTTP server
	if err := server.Shutdown(ctx); err != nil {
		logrus.Errorf("Server forced to shutdown: %v", err)
	}

	// Close database connection
	sqlDB, err := db.DB()
	if err == nil {
		sqlDB.Close()
	}

	logrus.Info("Payment Service stopped")
}

func setupLogger(cfg *config.Config) {
	// Set log level
	level, err := logrus.ParseLevel(cfg.LogLevel)
	if err != nil {
		level = logrus.InfoLevel
	}
	logrus.SetLevel(level)

	// Set log format
	if cfg.LogFormat == "json" {
		logrus.SetFormatter(&logrus.JSONFormatter{
			TimestampFormat: time.RFC3339,
		})
	} else {
		logrus.SetFormatter(&logrus.TextFormatter{
			FullTimestamp:   true,
			TimestampFormat: time.RFC3339,
		})
	}

	// Set output
	logrus.SetOutput(os.Stdout)
}