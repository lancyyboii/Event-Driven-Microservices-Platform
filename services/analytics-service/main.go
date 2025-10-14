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
	"github.com/platform/analytics-service/internal/config"
	"github.com/platform/analytics-service/internal/database"
	"github.com/platform/analytics-service/internal/events"
	"github.com/platform/analytics-service/internal/handlers"
	"github.com/platform/analytics-service/internal/middleware"
	"github.com/platform/analytics-service/internal/repository"
	"github.com/platform/analytics-service/internal/services"
	"github.com/platform/analytics-service/pkg/logger"
	"github.com/platform/analytics-service/pkg/tracing"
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
	_, closer, err := tracing.InitJaeger(cfg.ServiceName, cfg.JaegerEndpoint)
	if err != nil {
		logger.WithError(err).Fatal("Failed to initialize Jaeger tracer")
	}
	defer closer.Close()

	// Initialize database
	db, err := database.NewMongoDB(cfg.MongoURI, cfg.DatabaseName)
	if err != nil {
		logger.WithError(err).Fatal("Failed to connect to MongoDB")
	}
	defer db.Disconnect(context.Background())

	// Initialize repositories
	analyticsRepo := repository.NewAnalyticsRepository(db, logger)
	metricsRepo := repository.NewMetricsRepository(db, logger)

	// Initialize services
	analyticsService := services.NewAnalyticsService(analyticsRepo, metricsRepo, logger)
	aggregationService := services.NewAggregationService(analyticsRepo, logger)

	// Initialize event consumer
	eventConsumer := events.NewConsumer(cfg, analyticsService, logger)

	// Start event consumption in background
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	go func() {
		if err := eventConsumer.Start(ctx); err != nil {
			logger.WithError(err).Error("Event consumer failed")
		}
	}()

	// Initialize GraphQL handler
	graphqlHandler := handlers.NewGraphQLHandler(analyticsService, aggregationService, logger)

	// Initialize HTTP router
	router := gin.New()
	router.Use(gin.Recovery())
	router.Use(middleware.LoggingMiddleware(logger))
	router.Use(middleware.TracingMiddleware())
	router.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"*"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"*"},
		ExposeHeaders:    []string{"*"},
		AllowCredentials: true,
	}))
	router.Use(gzip.Gzip(gzip.DefaultCompression))

	// Health check endpoint
	router.GET("/health", handlers.HealthHandler())
	router.GET("/metrics", handlers.MetricsHandler())

	// Analytics endpoints
	analyticsHandler := handlers.NewAnalyticsHandler(analyticsService, aggregationService, logger)
	v1 := router.Group("/api/v1")
	{
		v1.GET("/analytics/overview", analyticsHandler.GetOverview)
		v1.GET("/analytics/orders", analyticsHandler.GetOrderAnalytics)
		v1.GET("/analytics/users", analyticsHandler.GetUserAnalytics)
		v1.GET("/analytics/products", analyticsHandler.GetProductAnalytics)
		v1.GET("/analytics/revenue", analyticsHandler.GetRevenueAnalytics)
		v1.GET("/analytics/events", analyticsHandler.GetEventStream)
	}

	// GraphQL endpoints
	router.POST("/graphql", graphqlHandler.HandleGraphQL)
	router.GET("/graphql", graphqlHandler.HandleGraphQLPlayground)

	// WebSocket endpoint for real-time analytics
	router.GET("/ws/analytics", analyticsHandler.WebSocketHandler)

	// Start HTTP server
	srv := &http.Server{
		Addr:    fmt.Sprintf(":%s", cfg.Port),
		Handler: router,
	}

	// Graceful shutdown
	go func() {
		logger.WithField("port", cfg.Port).Info("Starting Analytics Service")
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.WithError(err).Fatal("Failed to start server")
		}
	}()

	// Wait for interrupt signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logger.Info("Shutting down Analytics Service...")

	// Shutdown with timeout
	ctx, cancel = context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.WithError(err).Fatal("Server forced to shutdown")
	}

	logger.Info("Analytics Service stopped")
}