package service

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/payment-service/internal/events"
	"github.com/payment-service/internal/gateway"
	"github.com/payment-service/internal/models"
	"github.com/payment-service/internal/repository"
)

var (
	ErrPaymentNotFound     = errors.New("payment not found")
	ErrInvalidPaymentState = errors.New("invalid payment state")
	ErrInsufficientFunds   = errors.New("insufficient funds")
	ErrPaymentExpired      = errors.New("payment expired")
	ErrRefundNotAllowed    = errors.New("refund not allowed")
	ErrInvalidAmount       = errors.New("invalid amount")
	ErrCardNotFound        = errors.New("payment card not found")
	ErrDuplicatePayment    = errors.New("duplicate payment")
)

type PaymentService interface {
	// Payment operations
	CreatePayment(ctx context.Context, req *CreatePaymentRequest) (*models.Payment, error)
	GetPayment(ctx context.Context, id uuid.UUID) (*models.Payment, error)
	GetPaymentsByOrderID(ctx context.Context, orderID uuid.UUID) ([]*models.Payment, error)
	GetPaymentsByUserID(ctx context.Context, userID uuid.UUID, limit, offset int) ([]*models.Payment, error)
	ProcessPayment(ctx context.Context, paymentID uuid.UUID) (*models.Payment, error)
	CancelPayment(ctx context.Context, paymentID uuid.UUID) (*models.Payment, error)

	// Refund operations
	CreateRefund(ctx context.Context, req *CreateRefundRequest) (*models.Refund, error)
	GetRefundsByPaymentID(ctx context.Context, paymentID uuid.UUID) ([]*models.Refund, error)

	// Payment method operations
	AddPaymentMethod(ctx context.Context, req *AddPaymentMethodRequest) (*models.PaymentCard, error)
	GetPaymentMethodsByUserID(ctx context.Context, userID uuid.UUID) ([]*models.PaymentCard, error)
	RemovePaymentMethod(ctx context.Context, cardID uuid.UUID, userID uuid.UUID) error
	SetDefaultPaymentMethod(ctx context.Context, cardID uuid.UUID, userID uuid.UUID) error

	// Webhook operations
	ProcessWebhook(ctx context.Context, payload []byte, signature string) error

	// Analytics
	GetPaymentStatistics(ctx context.Context, req *PaymentStatisticsRequest) (*PaymentStatistics, error)
}

type paymentService struct {
	repo           repository.PaymentRepository
	gateway        gateway.PaymentGateway
	eventPublisher events.Publisher
	logger         *slog.Logger
}

type CreatePaymentRequest struct {
	OrderID       uuid.UUID `json:"order_id" validate:"required"`
	UserID        uuid.UUID `json:"user_id" validate:"required"`
	Amount        float64   `json:"amount" validate:"required,gt=0"`
	Currency      string    `json:"currency" validate:"required,len=3"`
	Method        string    `json:"method" validate:"required,oneof=card bank_transfer digital_wallet"`
	Description   string    `json:"description"`
	PaymentCardID *uuid.UUID `json:"payment_card_id,omitempty"`
	Metadata      map[string]interface{} `json:"metadata,omitempty"`
}

type CreateRefundRequest struct {
	PaymentID uuid.UUID `json:"payment_id" validate:"required"`
	Amount    *float64  `json:"amount,omitempty"`
	Reason    string    `json:"reason" validate:"required"`
	Metadata  map[string]interface{} `json:"metadata,omitempty"`
}

type AddPaymentMethodRequest struct {
	UserID         uuid.UUID `json:"user_id" validate:"required"`
	CardNumber     string    `json:"card_number" validate:"required"`
	ExpiryMonth    int       `json:"expiry_month" validate:"required,min=1,max=12"`
	ExpiryYear     int       `json:"expiry_year" validate:"required"`
	CVV            string    `json:"cvv" validate:"required,len=3"`
	CardholderName string    `json:"cardholder_name" validate:"required"`
	IsDefault      bool      `json:"is_default"`
}

type PaymentStatisticsRequest struct {
	StartDate *time.Time `json:"start_date"`
	EndDate   *time.Time `json:"end_date"`
	UserID    *uuid.UUID `json:"user_id"`
	Currency  *string    `json:"currency"`
}

type PaymentStatistics struct {
	TotalPayments     int64   `json:"total_payments"`
	TotalAmount       float64 `json:"total_amount"`
	SuccessfulPayments int64  `json:"successful_payments"`
	FailedPayments    int64   `json:"failed_payments"`
	RefundedPayments  int64   `json:"refunded_payments"`
	TotalRefunds      float64 `json:"total_refunds"`
	AverageAmount     float64 `json:"average_amount"`
	PaymentsByMethod  map[string]int64 `json:"payments_by_method"`
	PaymentsByStatus  map[string]int64 `json:"payments_by_status"`
}

func NewPaymentService(
	repo repository.PaymentRepository,
	gateway gateway.PaymentGateway,
	eventPublisher events.Publisher,
	logger *slog.Logger,
) PaymentService {
	return &paymentService{
		repo:           repo,
		gateway:        gateway,
		eventPublisher: eventPublisher,
		logger:         logger,
	}
}

func (s *paymentService) CreatePayment(ctx context.Context, req *CreatePaymentRequest) (*models.Payment, error) {
	s.logger.Info("Creating payment", "order_id", req.OrderID, "user_id", req.UserID, "amount", req.Amount)

	// Validate amount
	if req.Amount <= 0 {
		return nil, ErrInvalidAmount
	}

	// Check for duplicate payments for the same order
	existingPayments, err := s.repo.GetPaymentsByOrderID(ctx, req.OrderID)
	if err != nil {
		return nil, fmt.Errorf("failed to check existing payments: %w", err)
	}

	for _, payment := range existingPayments {
		if payment.Status == models.PaymentStatusPending || payment.Status == models.PaymentStatusProcessing {
			return nil, ErrDuplicatePayment
		}
	}

	// Create payment intent with gateway
	gatewayReq := &gateway.CreatePaymentIntentRequest{
		Amount:      req.Amount,
		Currency:    req.Currency,
		Description: req.Description,
		Metadata:    req.Metadata,
	}

	gatewayResp, err := s.gateway.CreatePaymentIntent(ctx, gatewayReq)
	if err != nil {
		return nil, fmt.Errorf("failed to create payment intent: %w", err)
	}

	// Create payment record
	payment := &models.Payment{
		ID:                uuid.New(),
		OrderID:           req.OrderID,
		UserID:            req.UserID,
		Amount:            req.Amount,
		Currency:          req.Currency,
		Status:            models.PaymentStatusPending,
		Method:            req.Method,
		Description:       req.Description,
		GatewayPaymentID:  gatewayResp.PaymentIntentID,
		GatewayCustomerID: gatewayResp.CustomerID,
		PaymentCardID:     req.PaymentCardID,
		Metadata:          req.Metadata,
		CreatedAt:         time.Now(),
		UpdatedAt:         time.Now(),
	}

	if err := s.repo.CreatePayment(ctx, payment); err != nil {
		return nil, fmt.Errorf("failed to create payment: %w", err)
	}

	// Create initial transaction
	transaction := &models.Transaction{
		ID:        uuid.New(),
		PaymentID: payment.ID,
		Type:      models.TransactionTypePayment,
		Amount:    req.Amount,
		Status:    models.TransactionStatusPending,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}

	if err := s.repo.CreateTransaction(ctx, transaction); err != nil {
		s.logger.Error("Failed to create transaction", "error", err)
	}

	// Publish payment created event
	event := &events.Event{
		ID:        uuid.New().String(),
		Type:      events.PaymentCreated,
		Timestamp: time.Now(),
		Data: events.PaymentCreatedData{
			PaymentID: payment.ID,
			OrderID:   payment.OrderID,
			UserID:    payment.UserID,
			Amount:    payment.Amount,
			Currency:  payment.Currency,
			Method:    payment.Method,
			Status:    string(payment.Status),
		},
	}

	if err := s.eventPublisher.Publish(ctx, event); err != nil {
		s.logger.Error("Failed to publish payment created event", "error", err)
	}

	s.logger.Info("Payment created successfully", "payment_id", payment.ID)
	return payment, nil
}

func (s *paymentService) GetPayment(ctx context.Context, id uuid.UUID) (*models.Payment, error) {
	payment, err := s.repo.GetPaymentByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get payment: %w", err)
	}
	if payment == nil {
		return nil, ErrPaymentNotFound
	}
	return payment, nil
}

func (s *paymentService) GetPaymentsByOrderID(ctx context.Context, orderID uuid.UUID) ([]*models.Payment, error) {
	return s.repo.GetPaymentsByOrderID(ctx, orderID)
}

func (s *paymentService) GetPaymentsByUserID(ctx context.Context, userID uuid.UUID, limit, offset int) ([]*models.Payment, error) {
	return s.repo.GetPaymentsByUserID(ctx, userID, limit, offset)
}

func (s *paymentService) ProcessPayment(ctx context.Context, paymentID uuid.UUID) (*models.Payment, error) {
	s.logger.Info("Processing payment", "payment_id", paymentID)

	payment, err := s.repo.GetPaymentByID(ctx, paymentID)
	if err != nil {
		return nil, fmt.Errorf("failed to get payment: %w", err)
	}
	if payment == nil {
		return nil, ErrPaymentNotFound
	}

	// Check if payment can be processed
	if payment.Status != models.PaymentStatusPending {
		return nil, ErrInvalidPaymentState
	}

	// Check if payment has expired (24 hours)
	if time.Since(payment.CreatedAt) > 24*time.Hour {
		payment.Status = models.PaymentStatusExpired
		if err := s.repo.UpdatePayment(ctx, payment); err != nil {
			s.logger.Error("Failed to update expired payment", "error", err)
		}
		return nil, ErrPaymentExpired
	}

	// Update payment status to processing
	payment.Status = models.PaymentStatusProcessing
	payment.UpdatedAt = time.Now()
	if err := s.repo.UpdatePayment(ctx, payment); err != nil {
		return nil, fmt.Errorf("failed to update payment status: %w", err)
	}

	// Capture payment with gateway
	captureReq := &gateway.CapturePaymentRequest{
		PaymentIntentID: payment.GatewayPaymentID,
		Amount:          payment.Amount,
	}

	captureResp, err := s.gateway.CapturePayment(ctx, captureReq)
	if err != nil {
		// Update payment status to failed
		payment.Status = models.PaymentStatusFailed
		payment.FailureReason = err.Error()
		payment.UpdatedAt = time.Now()
		if updateErr := s.repo.UpdatePayment(ctx, payment); updateErr != nil {
			s.logger.Error("Failed to update failed payment", "error", updateErr)
		}

		// Publish payment failed event
		event := &events.Event{
			ID:        uuid.New().String(),
			Type:      events.PaymentFailed,
			Timestamp: time.Now(),
			Data: events.PaymentFailedData{
				PaymentID:     payment.ID,
				OrderID:       payment.OrderID,
				UserID:        payment.UserID,
				Amount:        payment.Amount,
				Currency:      payment.Currency,
				FailureReason: err.Error(),
			},
		}

		if pubErr := s.eventPublisher.Publish(ctx, event); pubErr != nil {
			s.logger.Error("Failed to publish payment failed event", "error", pubErr)
		}

		return payment, fmt.Errorf("failed to capture payment: %w", err)
	}

	// Update payment status to completed
	payment.Status = models.PaymentStatusCompleted
	payment.GatewayTransactionID = captureResp.TransactionID
	payment.ProcessedAt = &captureResp.ProcessedAt
	payment.UpdatedAt = time.Now()

	if err := s.repo.UpdatePayment(ctx, payment); err != nil {
		return nil, fmt.Errorf("failed to update completed payment: %w", err)
	}

	// Update transaction status
	transactions, err := s.repo.GetTransactionsByPaymentID(ctx, paymentID)
	if err == nil && len(transactions) > 0 {
		transaction := transactions[0]
		transaction.Status = models.TransactionStatusCompleted
		transaction.GatewayTransactionID = captureResp.TransactionID
		transaction.UpdatedAt = time.Now()
		if err := s.repo.UpdateTransaction(ctx, transaction); err != nil {
			s.logger.Error("Failed to update transaction", "error", err)
		}
	}

	// Publish payment completed event
	event := &events.Event{
		ID:        uuid.New().String(),
		Type:      events.PaymentCompleted,
		Timestamp: time.Now(),
		Data: events.PaymentCompletedData{
			PaymentID:            payment.ID,
			OrderID:              payment.OrderID,
			UserID:               payment.UserID,
			Amount:               payment.Amount,
			Currency:             payment.Currency,
			Method:               payment.Method,
			GatewayTransactionID: payment.GatewayTransactionID,
			ProcessedAt:          *payment.ProcessedAt,
		},
	}

	if err := s.eventPublisher.Publish(ctx, event); err != nil {
		s.logger.Error("Failed to publish payment completed event", "error", err)
	}

	s.logger.Info("Payment processed successfully", "payment_id", paymentID)
	return payment, nil
}

func (s *paymentService) CancelPayment(ctx context.Context, paymentID uuid.UUID) (*models.Payment, error) {
	s.logger.Info("Cancelling payment", "payment_id", paymentID)

	payment, err := s.repo.GetPaymentByID(ctx, paymentID)
	if err != nil {
		return nil, fmt.Errorf("failed to get payment: %w", err)
	}
	if payment == nil {
		return nil, ErrPaymentNotFound
	}

	// Check if payment can be cancelled
	if payment.Status != models.PaymentStatusPending && payment.Status != models.PaymentStatusProcessing {
		return nil, ErrInvalidPaymentState
	}

	// Cancel payment with gateway if needed
	if payment.Status == models.PaymentStatusProcessing {
		// In a real implementation, you might need to void the payment intent
		s.logger.Info("Cancelling payment intent with gateway", "payment_intent_id", payment.GatewayPaymentID)
	}

	// Update payment status
	payment.Status = models.PaymentStatusCancelled
	payment.UpdatedAt = time.Now()

	if err := s.repo.UpdatePayment(ctx, payment); err != nil {
		return nil, fmt.Errorf("failed to update cancelled payment: %w", err)
	}

	// Publish payment cancelled event
	event := &events.Event{
		ID:        uuid.New().String(),
		Type:      events.PaymentCancelled,
		Timestamp: time.Now(),
		Data: events.PaymentCancelledData{
			PaymentID: payment.ID,
			OrderID:   payment.OrderID,
			UserID:    payment.UserID,
			Amount:    payment.Amount,
			Currency:  payment.Currency,
		},
	}

	if err := s.eventPublisher.Publish(ctx, event); err != nil {
		s.logger.Error("Failed to publish payment cancelled event", "error", err)
	}

	s.logger.Info("Payment cancelled successfully", "payment_id", paymentID)
	return payment, nil
}

func (s *paymentService) CreateRefund(ctx context.Context, req *CreateRefundRequest) (*models.Refund, error) {
	s.logger.Info("Creating refund", "payment_id", req.PaymentID)

	payment, err := s.repo.GetPaymentByID(ctx, req.PaymentID)
	if err != nil {
		return nil, fmt.Errorf("failed to get payment: %w", err)
	}
	if payment == nil {
		return nil, ErrPaymentNotFound
	}

	// Check if refund is allowed
	if payment.Status != models.PaymentStatusCompleted {
		return nil, ErrRefundNotAllowed
	}

	// Calculate refund amount
	refundAmount := payment.Amount
	if req.Amount != nil {
		if *req.Amount <= 0 || *req.Amount > payment.Amount {
			return nil, ErrInvalidAmount
		}
		refundAmount = *req.Amount
	}

	// Check if total refunds don't exceed payment amount
	existingRefunds, err := s.repo.GetRefundsByPaymentID(ctx, req.PaymentID)
	if err != nil {
		return nil, fmt.Errorf("failed to get existing refunds: %w", err)
	}

	totalRefunded := 0.0
	for _, refund := range existingRefunds {
		if refund.Status == models.RefundStatusCompleted {
			totalRefunded += refund.Amount
		}
	}

	if totalRefunded+refundAmount > payment.Amount {
		return nil, ErrInvalidAmount
	}

	// Create refund with gateway
	gatewayReq := &gateway.RefundPaymentRequest{
		PaymentIntentID: payment.GatewayPaymentID,
		Amount:          refundAmount,
		Reason:          req.Reason,
		Metadata:        req.Metadata,
	}

	gatewayResp, err := s.gateway.RefundPayment(ctx, gatewayReq)
	if err != nil {
		return nil, fmt.Errorf("failed to create refund with gateway: %w", err)
	}

	// Create refund record
	refund := &models.Refund{
		ID:                   uuid.New(),
		PaymentID:            req.PaymentID,
		Amount:               refundAmount,
		Reason:               req.Reason,
		Status:               models.RefundStatusPending,
		GatewayRefundID:      gatewayResp.RefundID,
		Metadata:             req.Metadata,
		CreatedAt:            time.Now(),
		UpdatedAt:            time.Now(),
	}

	if err := s.repo.CreateRefund(ctx, refund); err != nil {
		return nil, fmt.Errorf("failed to create refund: %w", err)
	}

	// In a real implementation, you might need to wait for gateway confirmation
	// For simulation, we'll mark it as completed immediately
	refund.Status = models.RefundStatusCompleted
	refund.ProcessedAt = &time.Now()
	refund.UpdatedAt = time.Now()

	if err := s.repo.UpdateRefund(ctx, refund); err != nil {
		s.logger.Error("Failed to update refund status", "error", err)
	}

	// Create refund transaction
	transaction := &models.Transaction{
		ID:        uuid.New(),
		PaymentID: payment.ID,
		Type:      models.TransactionTypeRefund,
		Amount:    -refundAmount, // Negative amount for refund
		Status:    models.TransactionStatusCompleted,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}

	if err := s.repo.CreateTransaction(ctx, transaction); err != nil {
		s.logger.Error("Failed to create refund transaction", "error", err)
	}

	// Publish refund created event
	event := &events.Event{
		ID:        uuid.New().String(),
		Type:      events.RefundCreated,
		Timestamp: time.Now(),
		Data: events.RefundCreatedData{
			RefundID:  refund.ID,
			PaymentID: refund.PaymentID,
			Amount:    refund.Amount,
			Reason:    refund.Reason,
			Status:    string(refund.Status),
		},
	}

	if err := s.eventPublisher.Publish(ctx, event); err != nil {
		s.logger.Error("Failed to publish refund created event", "error", err)
	}

	s.logger.Info("Refund created successfully", "refund_id", refund.ID)
	return refund, nil
}

func (s *paymentService) GetRefundsByPaymentID(ctx context.Context, paymentID uuid.UUID) ([]*models.Refund, error) {
	return s.repo.GetRefundsByPaymentID(ctx, paymentID)
}

func (s *paymentService) AddPaymentMethod(ctx context.Context, req *AddPaymentMethodRequest) (*models.PaymentCard, error) {
	s.logger.Info("Adding payment method", "user_id", req.UserID)

	// Create customer with gateway if needed
	customerReq := &gateway.CreateCustomerRequest{
		UserID: req.UserID,
	}

	customerResp, err := s.gateway.CreateCustomer(ctx, customerReq)
	if err != nil {
		return nil, fmt.Errorf("failed to create customer: %w", err)
	}

	// Add payment method to gateway
	methodReq := &gateway.AddPaymentMethodRequest{
		CustomerID:     customerResp.CustomerID,
		CardNumber:     req.CardNumber,
		ExpiryMonth:    req.ExpiryMonth,
		ExpiryYear:     req.ExpiryYear,
		CVV:            req.CVV,
		CardholderName: req.CardholderName,
	}

	methodResp, err := s.gateway.AddPaymentMethod(ctx, methodReq)
	if err != nil {
		return nil, fmt.Errorf("failed to add payment method: %w", err)
	}

	// If this is the default card, unset other default cards
	if req.IsDefault {
		if err := s.repo.UnsetDefaultPaymentCards(ctx, req.UserID); err != nil {
			s.logger.Error("Failed to unset default payment cards", "error", err)
		}
	}

	// Create payment card record
	card := &models.PaymentCard{
		ID:                   uuid.New(),
		UserID:               req.UserID,
		GatewayCustomerID:    customerResp.CustomerID,
		GatewayPaymentMethodID: methodResp.PaymentMethodID,
		Last4:                methodResp.Last4,
		Brand:                methodResp.Brand,
		ExpiryMonth:          req.ExpiryMonth,
		ExpiryYear:           req.ExpiryYear,
		CardholderName:       req.CardholderName,
		Fingerprint:          methodResp.Fingerprint,
		IsDefault:            req.IsDefault,
		CreatedAt:            time.Now(),
		UpdatedAt:            time.Now(),
	}

	if err := s.repo.CreatePaymentCard(ctx, card); err != nil {
		return nil, fmt.Errorf("failed to create payment card: %w", err)
	}

	// Publish payment method added event
	event := &events.Event{
		ID:        uuid.New().String(),
		Type:      events.PaymentMethodAdded,
		Timestamp: time.Now(),
		Data: events.PaymentMethodAddedData{
			CardID:    card.ID,
			UserID:    card.UserID,
			Last4:     card.Last4,
			Brand:     card.Brand,
			IsDefault: card.IsDefault,
		},
	}

	if err := s.eventPublisher.Publish(ctx, event); err != nil {
		s.logger.Error("Failed to publish payment method added event", "error", err)
	}

	s.logger.Info("Payment method added successfully", "card_id", card.ID)
	return card, nil
}

func (s *paymentService) GetPaymentMethodsByUserID(ctx context.Context, userID uuid.UUID) ([]*models.PaymentCard, error) {
	return s.repo.GetPaymentCardsByUserID(ctx, userID)
}

func (s *paymentService) RemovePaymentMethod(ctx context.Context, cardID uuid.UUID, userID uuid.UUID) error {
	s.logger.Info("Removing payment method", "card_id", cardID, "user_id", userID)

	card, err := s.repo.GetPaymentCardByID(ctx, cardID)
	if err != nil {
		return fmt.Errorf("failed to get payment card: %w", err)
	}
	if card == nil || card.UserID != userID {
		return ErrCardNotFound
	}

	// Remove from gateway
	removeReq := &gateway.RemovePaymentMethodRequest{
		PaymentMethodID: card.GatewayPaymentMethodID,
	}

	if err := s.gateway.RemovePaymentMethod(ctx, removeReq); err != nil {
		s.logger.Error("Failed to remove payment method from gateway", "error", err)
		// Continue with local removal even if gateway fails
	}

	// Remove from database
	if err := s.repo.DeletePaymentCard(ctx, cardID); err != nil {
		return fmt.Errorf("failed to delete payment card: %w", err)
	}

	// Publish payment method removed event
	event := &events.Event{
		ID:        uuid.New().String(),
		Type:      events.PaymentMethodRemoved,
		Timestamp: time.Now(),
		Data: events.PaymentMethodRemovedData{
			CardID: cardID,
			UserID: userID,
		},
	}

	if err := s.eventPublisher.Publish(ctx, event); err != nil {
		s.logger.Error("Failed to publish payment method removed event", "error", err)
	}

	s.logger.Info("Payment method removed successfully", "card_id", cardID)
	return nil
}

func (s *paymentService) SetDefaultPaymentMethod(ctx context.Context, cardID uuid.UUID, userID uuid.UUID) error {
	s.logger.Info("Setting default payment method", "card_id", cardID, "user_id", userID)

	card, err := s.repo.GetPaymentCardByID(ctx, cardID)
	if err != nil {
		return fmt.Errorf("failed to get payment card: %w", err)
	}
	if card == nil || card.UserID != userID {
		return ErrCardNotFound
	}

	// Unset other default cards
	if err := s.repo.UnsetDefaultPaymentCards(ctx, userID); err != nil {
		return fmt.Errorf("failed to unset default payment cards: %w", err)
	}

	// Set this card as default
	card.IsDefault = true
	card.UpdatedAt = time.Now()

	if err := s.repo.UpdatePaymentCard(ctx, card); err != nil {
		return fmt.Errorf("failed to update payment card: %w", err)
	}

	s.logger.Info("Default payment method set successfully", "card_id", cardID)
	return nil
}

func (s *paymentService) ProcessWebhook(ctx context.Context, payload []byte, signature string) error {
	s.logger.Info("Processing webhook")

	// Verify webhook signature
	if !s.gateway.VerifyWebhookSignature(payload, signature) {
		return errors.New("invalid webhook signature")
	}

	// Create webhook record
	webhook := &models.PaymentWebhook{
		ID:        uuid.New(),
		EventType: "payment.webhook", // This would be parsed from payload
		Payload:   string(payload),
		Signature: signature,
		Processed: false,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}

	if err := s.repo.CreatePaymentWebhook(ctx, webhook); err != nil {
		return fmt.Errorf("failed to create webhook record: %w", err)
	}

	// Process webhook (implementation would depend on gateway)
	// For now, just mark as processed
	webhook.Processed = true
	webhook.ProcessedAt = &time.Now()
	webhook.UpdatedAt = time.Now()

	if err := s.repo.UpdatePaymentWebhook(ctx, webhook); err != nil {
		s.logger.Error("Failed to update webhook", "error", err)
	}

	s.logger.Info("Webhook processed successfully", "webhook_id", webhook.ID)
	return nil
}

func (s *paymentService) GetPaymentStatistics(ctx context.Context, req *PaymentStatisticsRequest) (*PaymentStatistics, error) {
	stats, err := s.repo.GetPaymentStatistics(ctx, req.StartDate, req.EndDate, req.UserID, req.Currency)
	if err != nil {
		return nil, fmt.Errorf("failed to get payment statistics: %w", err)
	}

	return &PaymentStatistics{
		TotalPayments:     stats.TotalPayments,
		TotalAmount:       stats.TotalAmount,
		SuccessfulPayments: stats.SuccessfulPayments,
		FailedPayments:    stats.FailedPayments,
		RefundedPayments:  stats.RefundedPayments,
		TotalRefunds:      stats.TotalRefunds,
		AverageAmount:     stats.AverageAmount,
		PaymentsByMethod:  stats.PaymentsByMethod,
		PaymentsByStatus:  stats.PaymentsByStatus,
	}, nil
}