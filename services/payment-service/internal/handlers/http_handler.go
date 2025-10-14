package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/payment-service/internal/models"
	"github.com/payment-service/internal/service"
)

// HTTPHandler handles HTTP requests
type HTTPHandler struct {
	paymentService service.PaymentService
}

// NewHTTPHandler creates a new HTTP handler
func NewHTTPHandler(paymentService service.PaymentService) *HTTPHandler {
	return &HTTPHandler{
		paymentService: paymentService,
	}
}

// Response structures
type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	Message string      `json:"message,omitempty"`
}

type PaginatedResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data"`
	Meta    PaginationMeta `json:"meta"`
}

type PaginationMeta struct {
	Total  int `json:"total"`
	Limit  int `json:"limit"`
	Offset int `json:"offset"`
	Count  int `json:"count"`
}

// Request structures
type CreatePaymentRequest struct {
	OrderID       string            `json:"order_id" binding:"required,uuid"`
	UserID        string            `json:"user_id" binding:"required,uuid"`
	Amount        int64             `json:"amount" binding:"required,min=1"`
	Currency      string            `json:"currency" binding:"required,oneof=USD EUR GBP JPY"`
	PaymentMethod string            `json:"payment_method" binding:"required,oneof=credit_card debit_card bank_transfer digital_wallet"`
	Description   string            `json:"description"`
	Metadata      map[string]string `json:"metadata"`
	AutoCapture   bool              `json:"auto_capture"`
}

type CreateRefundRequest struct {
	PaymentID   string `json:"payment_id" binding:"required,uuid"`
	Amount      int64  `json:"amount" binding:"required,min=1"`
	Reason      string `json:"reason" binding:"required"`
	Description string `json:"description"`
}

type CancelPaymentRequest struct {
	Reason string `json:"reason" binding:"required"`
}

type AddPaymentMethodRequest struct {
	UserID    string `json:"user_id" binding:"required,uuid"`
	CardToken string `json:"card_token" binding:"required"`
	IsDefault bool   `json:"is_default"`
}

type ProcessWebhookRequest struct {
	EventType string                 `json:"event_type" binding:"required"`
	Data      map[string]interface{} `json:"data" binding:"required"`
	Signature string                 `json:"signature"`
}

// Payment endpoints

// CreatePayment creates a new payment
// @Summary Create a new payment
// @Description Create a new payment for an order
// @Tags payments
// @Accept json
// @Produce json
// @Param payment body CreatePaymentRequest true "Payment creation request"
// @Success 201 {object} APIResponse{data=models.Payment}
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/payments [post]
func (h *HTTPHandler) CreatePayment(c *gin.Context) {
	var req CreatePaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	orderID, _ := uuid.Parse(req.OrderID)
	userID, _ := uuid.Parse(req.UserID)

	serviceReq := services.CreatePaymentRequest{
		OrderID:       orderID,
		UserID:        userID,
		Amount:        req.Amount,
		Currency:      models.Currency(req.Currency),
		PaymentMethod: models.PaymentMethod(req.PaymentMethod),
		Description:   req.Description,
		Metadata:      req.Metadata,
		AutoCapture:   req.AutoCapture,
	}

	payment, err := h.paymentService.CreatePayment(serviceReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, APIResponse{
		Success: true,
		Data:    payment,
		Message: "Payment created successfully",
	})
}

// GetPayment retrieves a payment by ID
// @Summary Get payment by ID
// @Description Retrieve a payment by its ID
// @Tags payments
// @Produce json
// @Param id path string true "Payment ID"
// @Success 200 {object} APIResponse{data=models.Payment}
// @Failure 400 {object} APIResponse
// @Failure 404 {object} APIResponse
// @Router /api/v1/payments/{id} [get]
func (h *HTTPHandler) GetPayment(c *gin.Context) {
	paymentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid payment ID",
		})
		return
	}

	payment, err := h.paymentService.GetPayment(paymentID)
	if err != nil {
		c.JSON(http.StatusNotFound, APIResponse{
			Success: false,
			Error:   "Payment not found",
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Data:    payment,
	})
}

// GetPaymentByOrderID retrieves a payment by order ID
// @Summary Get payment by order ID
// @Description Retrieve a payment by its order ID
// @Tags payments
// @Produce json
// @Param order_id path string true "Order ID"
// @Success 200 {object} APIResponse{data=models.Payment}
// @Failure 400 {object} APIResponse
// @Failure 404 {object} APIResponse
// @Router /api/v1/payments/order/{order_id} [get]
func (h *HTTPHandler) GetPaymentByOrderID(c *gin.Context) {
	orderID, err := uuid.Parse(c.Param("order_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid order ID",
		})
		return
	}

	payment, err := h.paymentService.GetPaymentByOrderID(orderID)
	if err != nil {
		c.JSON(http.StatusNotFound, APIResponse{
			Success: false,
			Error:   "Payment not found",
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Data:    payment,
	})
}

// GetUserPayments retrieves payments for a user
// @Summary Get user payments
// @Description Retrieve payments for a specific user with pagination
// @Tags payments
// @Produce json
// @Param user_id path string true "User ID"
// @Param limit query int false "Number of payments to return" default(10)
// @Param offset query int false "Number of payments to skip" default(0)
// @Success 200 {object} PaginatedResponse{data=[]models.Payment}
// @Failure 400 {object} APIResponse
// @Router /api/v1/payments/user/{user_id} [get]
func (h *HTTPHandler) GetUserPayments(c *gin.Context) {
	userID, err := uuid.Parse(c.Param("user_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid user ID",
		})
		return
	}

	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	if limit > 100 {
		limit = 100 // Cap at 100
	}

	payments, err := h.paymentService.GetUserPayments(userID, limit, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, PaginatedResponse{
		Success: true,
		Data:    payments,
		Meta: PaginationMeta{
			Limit:  limit,
			Offset: offset,
			Count:  len(payments),
		},
	})
}

// ProcessPayment processes a payment
// @Summary Process payment
// @Description Process a pending payment
// @Tags payments
// @Produce json
// @Param id path string true "Payment ID"
// @Success 200 {object} APIResponse{data=models.Payment}
// @Failure 400 {object} APIResponse
// @Failure 404 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/payments/{id}/process [post]
func (h *HTTPHandler) ProcessPayment(c *gin.Context) {
	paymentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid payment ID",
		})
		return
	}

	payment, err := h.paymentService.ProcessPayment(paymentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Data:    payment,
		Message: "Payment processed successfully",
	})
}

// CancelPayment cancels a payment
// @Summary Cancel payment
// @Description Cancel a pending or processing payment
// @Tags payments
// @Accept json
// @Produce json
// @Param id path string true "Payment ID"
// @Param request body CancelPaymentRequest true "Cancellation request"
// @Success 200 {object} APIResponse
// @Failure 400 {object} APIResponse
// @Failure 404 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/payments/{id}/cancel [post]
func (h *HTTPHandler) CancelPayment(c *gin.Context) {
	paymentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid payment ID",
		})
		return
	}

	var req CancelPaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	err = h.paymentService.CancelPayment(paymentID, req.Reason)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Message: "Payment cancelled successfully",
	})
}

// Refund endpoints

// CreateRefund creates a new refund
// @Summary Create refund
// @Description Create a refund for a payment
// @Tags refunds
// @Accept json
// @Produce json
// @Param refund body CreateRefundRequest true "Refund creation request"
// @Success 201 {object} APIResponse{data=models.Refund}
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/refunds [post]
func (h *HTTPHandler) CreateRefund(c *gin.Context) {
	var req CreateRefundRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	paymentID, _ := uuid.Parse(req.PaymentID)

	serviceReq := services.CreateRefundRequest{
		PaymentID:   paymentID,
		Amount:      req.Amount,
		Reason:      req.Reason,
		Description: req.Description,
	}

	refund, err := h.paymentService.CreateRefund(serviceReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, APIResponse{
		Success: true,
		Data:    refund,
		Message: "Refund created successfully",
	})
}

// GetPaymentRefunds retrieves refunds for a payment
// @Summary Get payment refunds
// @Description Retrieve all refunds for a specific payment
// @Tags refunds
// @Produce json
// @Param payment_id path string true "Payment ID"
// @Success 200 {object} APIResponse{data=[]models.Refund}
// @Failure 400 {object} APIResponse
// @Router /api/v1/payments/{payment_id}/refunds [get]
func (h *HTTPHandler) GetPaymentRefunds(c *gin.Context) {
	paymentID, err := uuid.Parse(c.Param("payment_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid payment ID",
		})
		return
	}

	refunds, err := h.paymentService.GetPaymentRefunds(paymentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Data:    refunds,
	})
}

// Payment method endpoints

// AddPaymentMethod adds a payment method for a user
// @Summary Add payment method
// @Description Add a new payment method for a user
// @Tags payment-methods
// @Accept json
// @Produce json
// @Param method body AddPaymentMethodRequest true "Payment method request"
// @Success 201 {object} APIResponse{data=models.PaymentCard}
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/payment-methods [post]
func (h *HTTPHandler) AddPaymentMethod(c *gin.Context) {
	var req AddPaymentMethodRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	userID, _ := uuid.Parse(req.UserID)

	serviceReq := services.AddPaymentMethodRequest{
		UserID:    userID,
		CardToken: req.CardToken,
		IsDefault: req.IsDefault,
	}

	card, err := h.paymentService.AddPaymentMethod(serviceReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, APIResponse{
		Success: true,
		Data:    card,
		Message: "Payment method added successfully",
	})
}

// GetUserPaymentMethods retrieves payment methods for a user
// @Summary Get user payment methods
// @Description Retrieve all payment methods for a specific user
// @Tags payment-methods
// @Produce json
// @Param user_id path string true "User ID"
// @Success 200 {object} APIResponse{data=[]models.PaymentCard}
// @Failure 400 {object} APIResponse
// @Router /api/v1/payment-methods/user/{user_id} [get]
func (h *HTTPHandler) GetUserPaymentMethods(c *gin.Context) {
	userID, err := uuid.Parse(c.Param("user_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid user ID",
		})
		return
	}

	cards, err := h.paymentService.GetUserPaymentMethods(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Data:    cards,
	})
}

// RemovePaymentMethod removes a payment method
// @Summary Remove payment method
// @Description Remove a payment method for a user
// @Tags payment-methods
// @Produce json
// @Param id path string true "Payment Method ID"
// @Param user_id query string true "User ID"
// @Success 200 {object} APIResponse
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/payment-methods/{id} [delete]
func (h *HTTPHandler) RemovePaymentMethod(c *gin.Context) {
	cardID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid payment method ID",
		})
		return
	}

	userID, err := uuid.Parse(c.Query("user_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid user ID",
		})
		return
	}

	err = h.paymentService.RemovePaymentMethod(cardID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Message: "Payment method removed successfully",
	})
}

// SetDefaultPaymentMethod sets a payment method as default
// @Summary Set default payment method
// @Description Set a payment method as the default for a user
// @Tags payment-methods
// @Produce json
// @Param id path string true "Payment Method ID"
// @Param user_id query string true "User ID"
// @Success 200 {object} APIResponse
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/payment-methods/{id}/default [post]
func (h *HTTPHandler) SetDefaultPaymentMethod(c *gin.Context) {
	cardID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid payment method ID",
		})
		return
	}

	userID, err := uuid.Parse(c.Query("user_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   "Invalid user ID",
		})
		return
	}

	err = h.paymentService.SetDefaultPaymentMethod(cardID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Message: "Default payment method updated successfully",
	})
}

// Webhook endpoints

// ProcessWebhook processes webhook events from payment gateway
// @Summary Process webhook
// @Description Process webhook events from the payment gateway
// @Tags webhooks
// @Accept json
// @Produce json
// @Param webhook body ProcessWebhookRequest true "Webhook request"
// @Success 200 {object} APIResponse
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/webhooks [post]
func (h *HTTPHandler) ProcessWebhook(c *gin.Context) {
	var req ProcessWebhookRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	// TODO: Verify webhook signature
	// if !h.verifyWebhookSignature(req.Signature, req.Data) {
	//     c.JSON(http.StatusUnauthorized, APIResponse{
	//         Success: false,
	//         Error:   "Invalid webhook signature",
	//     })
	//     return
	// }

	err := h.paymentService.ProcessWebhook(req.EventType, req.Data)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Message: "Webhook processed successfully",
	})
}

// Analytics endpoints

// GetPaymentStats retrieves payment statistics
// @Summary Get payment statistics
// @Description Retrieve payment statistics for analytics
// @Tags analytics
// @Produce json
// @Param user_id query string false "User ID (optional)"
// @Param start_date query string false "Start date (RFC3339 format)"
// @Param end_date query string false "End date (RFC3339 format)"
// @Success 200 {object} APIResponse{data=repository.PaymentStats}
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /api/v1/analytics/payments [get]
func (h *HTTPHandler) GetPaymentStats(c *gin.Context) {
	var userID *uuid.UUID
	if userIDStr := c.Query("user_id"); userIDStr != "" {
		if id, err := uuid.Parse(userIDStr); err == nil {
			userID = &id
		} else {
			c.JSON(http.StatusBadRequest, APIResponse{
				Success: false,
				Error:   "Invalid user ID",
			})
			return
		}
	}

	// Default to last 30 days if not specified
	endDate := time.Now().UTC()
	startDate := endDate.AddDate(0, 0, -30)

	if startDateStr := c.Query("start_date"); startDateStr != "" {
		if date, err := time.Parse(time.RFC3339, startDateStr); err == nil {
			startDate = date
		} else {
			c.JSON(http.StatusBadRequest, APIResponse{
				Success: false,
				Error:   "Invalid start date format (use RFC3339)",
			})
			return
		}
	}

	if endDateStr := c.Query("end_date"); endDateStr != "" {
		if date, err := time.Parse(time.RFC3339, endDateStr); err == nil {
			endDate = date
		} else {
			c.JSON(http.StatusBadRequest, APIResponse{
				Success: false,
				Error:   "Invalid end date format (use RFC3339)",
			})
			return
		}
	}

	stats, err := h.paymentService.GetPaymentStats(userID, startDate, endDate)
	if err != nil {
		c.JSON(http.StatusInternalServerError, APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Data:    stats,
	})
}

// Health check endpoint

// HealthCheck returns the health status of the payment service
// @Summary Health check
// @Description Check the health status of the payment service
// @Tags health
// @Produce json
// @Success 200 {object} APIResponse
// @Router /health [get]
func (h *HTTPHandler) HealthCheck(c *gin.Context) {
	c.JSON(http.StatusOK, APIResponse{
		Success: true,
		Message: "Payment service is healthy",
		Data: gin.H{
			"service":   "payment-service",
			"status":    "healthy",
			"timestamp": time.Now().UTC(),
		},
	})
}

// GraphQL endpoint

// GraphQLHandler handles GraphQL requests
// @Summary GraphQL endpoint
// @Description Handle GraphQL queries and mutations
// @Tags graphql
// @Accept json
// @Produce json
// @Param query body map[string]interface{} true "GraphQL query"
// @Success 200 {object} map[string]interface{}
// @Failure 400 {object} APIResponse
// @Failure 500 {object} APIResponse
// @Router /graphql [post]
func (h *HTTPHandler) GraphQLHandler(graphqlHandler *GraphQLHandler) gin.HandlerFunc {
	return func(c *gin.Context) {
		var requestBody map[string]interface{}
		if err := c.ShouldBindJSON(&requestBody); err != nil {
			c.JSON(http.StatusBadRequest, APIResponse{
				Success: false,
				Error:   "Invalid JSON body",
			})
			return
		}

		query, ok := requestBody["query"].(string)
		if !ok {
			c.JSON(http.StatusBadRequest, APIResponse{
				Success: false,
				Error:   "Missing query field",
			})
			return
		}

		variables, _ := requestBody["variables"].(map[string]interface{})

		result := graphqlHandler.ExecuteQuery(c.Request.Context(), query, variables)
		
		// Convert result to JSON
		resultJSON, err := json.Marshal(result)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{
				Success: false,
				Error:   "Failed to serialize GraphQL result",
			})
			return
		}

		var resultMap map[string]interface{}
		if err := json.Unmarshal(resultJSON, &resultMap); err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{
				Success: false,
				Error:   "Failed to parse GraphQL result",
			})
			return
		}

		c.JSON(http.StatusOK, resultMap)
	}
}

// SetupRoutes sets up all the routes for the payment service
func SetupRoutes(router *gin.Engine, paymentService service.PaymentService, cfg interface{}) {
	// Create handlers
	httpHandler := NewHTTPHandler(paymentService)
	graphqlHandler, err := NewGraphQLHandler(paymentService)
	if err != nil {
		panic("Failed to create GraphQL handler: " + err.Error())
	}

	// API v1 routes
	v1 := router.Group("/api/v1")
	{
		// Payment routes
		payments := v1.Group("/payments")
		{
			payments.POST("", httpHandler.CreatePayment)
			payments.GET("/:id", httpHandler.GetPayment)
			payments.POST("/:id/process", httpHandler.ProcessPayment)
			payments.POST("/:id/cancel", httpHandler.CancelPayment)
			payments.GET("/order/:order_id", httpHandler.GetPaymentsByOrderID)
			payments.GET("/user/:user_id", httpHandler.GetPaymentsByUserID)
		}

		// Refund routes
		refunds := v1.Group("/refunds")
		{
			refunds.POST("", httpHandler.CreateRefund)
			refunds.GET("/payment/:payment_id", httpHandler.GetRefundsByPaymentID)
		}

		// Payment method routes
		paymentMethods := v1.Group("/payment-methods")
		{
			paymentMethods.POST("", httpHandler.AddPaymentMethod)
			paymentMethods.GET("/user/:user_id", httpHandler.GetPaymentMethodsByUserID)
			paymentMethods.DELETE("/:card_id", httpHandler.RemovePaymentMethod)
			paymentMethods.PUT("/:card_id/default", httpHandler.SetDefaultPaymentMethod)
		}

		// Webhook routes
		webhooks := v1.Group("/webhooks")
		{
			webhooks.POST("/stripe", httpHandler.ProcessWebhook)
		}

		// Analytics routes
		analytics := v1.Group("/analytics")
		{
			analytics.GET("/statistics", httpHandler.GetPaymentStatistics)
		}
	}

	// GraphQL endpoint
	router.POST("/graphql", httpHandler.GraphQLHandler(graphqlHandler))

	// Health check
	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"status":  "healthy",
			"service": "payment-service",
		})
	})
}