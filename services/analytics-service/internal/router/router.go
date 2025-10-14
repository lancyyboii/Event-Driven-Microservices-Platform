package router

import (
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/platform/analytics-service/internal/handlers"
	"github.com/platform/analytics-service/internal/middleware"
	"github.com/sirupsen/logrus"
)

func SetupRouter(
	analyticsHandler *handlers.AnalyticsHandler,
	graphqlHandler *handlers.GraphQLHandler,
	logger *logrus.Logger,
) *gin.Engine {
	// Set Gin mode
	gin.SetMode(gin.ReleaseMode)

	router := gin.New()

	// Middleware
	router.Use(gin.Recovery())
	router.Use(middleware.LoggingMiddleware(logger))
	router.Use(middleware.TracingMiddleware())
	router.Use(middleware.MetricsMiddleware())

	// CORS configuration
	config := cors.DefaultConfig()
	config.AllowAllOrigins = true
	config.AllowMethods = []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"}
	config.AllowHeaders = []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Requested-With"}
	router.Use(cors.New(config))

	// Health check endpoint
	router.GET("/health", analyticsHandler.GetHealthStatus)

	// API v1 routes
	v1 := router.Group("/api/v1")
	{
		// Analytics overview
		v1.GET("/overview", analyticsHandler.GetOverview)

		// Event logs
		v1.GET("/events", analyticsHandler.GetEventLogs)

		// User analytics
		v1.GET("/users/:userId/analytics", analyticsHandler.GetUserAnalytics)

		// Product analytics
		v1.GET("/products/:productId/analytics", analyticsHandler.GetProductAnalytics)

		// Order analytics
		v1.GET("/orders/:orderId/analytics", analyticsHandler.GetOrderAnalytics)

		// Metrics endpoints
		metrics := v1.Group("/metrics")
		{
			metrics.GET("/revenue", analyticsHandler.GetRevenueMetrics)
			metrics.GET("/users", analyticsHandler.GetUserMetrics)
			metrics.GET("/cached", analyticsHandler.GetCachedMetrics)
			metrics.POST("/refresh", analyticsHandler.RefreshMetrics)
		}

		// Top lists
		v1.GET("/products/top", analyticsHandler.GetTopProducts)
		v1.GET("/orders/recent", analyticsHandler.GetRecentOrders)
	}

	// GraphQL endpoints
	router.POST("/graphql", graphqlHandler.HandleGraphQL)
	router.GET("/graphql", graphqlHandler.HandleGraphQLPlayground)

	// WebSocket endpoint for real-time analytics (placeholder)
	router.GET("/ws", func(c *gin.Context) {
		c.JSON(200, gin.H{"message": "WebSocket endpoint - to be implemented"})
	})

	return router
}