package repository

import (
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/payment-service/internal/models"
	"gorm.io/gorm"
)

// PaymentRepository defines the interface for payment data operations
type PaymentRepository interface {
	// Payment CRUD operations
	CreatePayment(payment *models.Payment) error
	GetPaymentByID(id uuid.UUID) (*models.Payment, error)
	GetPaymentByOrderID(orderID uuid.UUID) (*models.Payment, error)
	GetPaymentByPaymentIntentID(paymentIntentID string) (*models.Payment, error)
	UpdatePayment(payment *models.Payment) error
	UpdatePaymentStatus(id uuid.UUID, status models.PaymentStatus) error
	DeletePayment(id uuid.UUID) error

	// Payment queries
	GetPaymentsByUserID(userID uuid.UUID, limit, offset int) ([]*models.Payment, error)
	GetPaymentsByStatus(status models.PaymentStatus, limit, offset int) ([]*models.Payment, error)
	GetPaymentsByDateRange(startDate, endDate time.Time, limit, offset int) ([]*models.Payment, error)
	GetPaymentStats(userID *uuid.UUID, startDate, endDate time.Time) (*PaymentStats, error)

	// Transaction operations
	CreateTransaction(transaction *models.Transaction) error
	GetTransactionsByPaymentID(paymentID uuid.UUID) ([]*models.Transaction, error)
	UpdateTransactionStatus(id uuid.UUID, status models.TransactionStatus) error

	// Refund operations
	CreateRefund(refund *models.Refund) error
	GetRefundsByPaymentID(paymentID uuid.UUID) ([]*models.Refund, error)
	UpdateRefundStatus(id uuid.UUID, status models.RefundStatus) error

	// Payment card operations
	CreatePaymentCard(card *models.PaymentCard) error
	GetPaymentCardsByUserID(userID uuid.UUID) ([]*models.PaymentCard, error)
	GetPaymentCardByID(id uuid.UUID) (*models.PaymentCard, error)
	UpdatePaymentCard(card *models.PaymentCard) error
	DeletePaymentCard(id uuid.UUID) error
	SetDefaultPaymentCard(userID, cardID uuid.UUID) error

	// Webhook operations
	CreateWebhook(webhook *models.PaymentWebhook) error
	GetUnprocessedWebhooks(limit int) ([]*models.PaymentWebhook, error)
	MarkWebhookProcessed(id uuid.UUID) error
	IncrementWebhookFailureCount(id uuid.UUID, failureReason string) error
}

// PaymentStats represents payment statistics
type PaymentStats struct {
	TotalPayments     int64   `json:"total_payments"`
	TotalAmount       int64   `json:"total_amount"`
	SuccessfulPayments int64  `json:"successful_payments"`
	FailedPayments    int64   `json:"failed_payments"`
	PendingPayments   int64   `json:"pending_payments"`
	TotalRefunds      int64   `json:"total_refunds"`
	RefundAmount      int64   `json:"refund_amount"`
	AverageAmount     float64 `json:"average_amount"`
}

// paymentRepository implements PaymentRepository interface
type paymentRepository struct {
	db *gorm.DB
}

// NewPaymentRepository creates a new payment repository
func NewPaymentRepository(db *gorm.DB) PaymentRepository {
	return &paymentRepository{db: db}
}

// CreatePayment creates a new payment record
func (r *paymentRepository) CreatePayment(payment *models.Payment) error {
	return r.db.Create(payment).Error
}

// GetPaymentByID retrieves a payment by ID with related data
func (r *paymentRepository) GetPaymentByID(id uuid.UUID) (*models.Payment, error) {
	var payment models.Payment
	err := r.db.Preload("Transactions").Preload("Refunds").First(&payment, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &payment, nil
}

// GetPaymentByOrderID retrieves a payment by order ID
func (r *paymentRepository) GetPaymentByOrderID(orderID uuid.UUID) (*models.Payment, error) {
	var payment models.Payment
	err := r.db.Preload("Transactions").Preload("Refunds").First(&payment, "order_id = ?", orderID).Error
	if err != nil {
		return nil, err
	}
	return &payment, nil
}

// GetPaymentByPaymentIntentID retrieves a payment by payment intent ID
func (r *paymentRepository) GetPaymentByPaymentIntentID(paymentIntentID string) (*models.Payment, error) {
	var payment models.Payment
	err := r.db.Preload("Transactions").Preload("Refunds").First(&payment, "payment_intent_id = ?", paymentIntentID).Error
	if err != nil {
		return nil, err
	}
	return &payment, nil
}

// UpdatePayment updates a payment record
func (r *paymentRepository) UpdatePayment(payment *models.Payment) error {
	return r.db.Save(payment).Error
}

// UpdatePaymentStatus updates only the payment status
func (r *paymentRepository) UpdatePaymentStatus(id uuid.UUID, status models.PaymentStatus) error {
	updates := map[string]interface{}{
		"status":     status,
		"updated_at": time.Now().UTC(),
	}
	
	if status == models.PaymentStatusCompleted || status == models.PaymentStatusFailed {
		updates["processed_at"] = time.Now().UTC()
	}
	
	return r.db.Model(&models.Payment{}).Where("id = ?", id).Updates(updates).Error
}

// DeletePayment soft deletes a payment
func (r *paymentRepository) DeletePayment(id uuid.UUID) error {
	return r.db.Delete(&models.Payment{}, "id = ?", id).Error
}

// GetPaymentsByUserID retrieves payments for a specific user
func (r *paymentRepository) GetPaymentsByUserID(userID uuid.UUID, limit, offset int) ([]*models.Payment, error) {
	var payments []*models.Payment
	err := r.db.Preload("Transactions").Preload("Refunds").
		Where("user_id = ?", userID).
		Order("created_at DESC").
		Limit(limit).Offset(offset).
		Find(&payments).Error
	return payments, err
}

// GetPaymentsByStatus retrieves payments by status
func (r *paymentRepository) GetPaymentsByStatus(status models.PaymentStatus, limit, offset int) ([]*models.Payment, error) {
	var payments []*models.Payment
	err := r.db.Preload("Transactions").Preload("Refunds").
		Where("status = ?", status).
		Order("created_at DESC").
		Limit(limit).Offset(offset).
		Find(&payments).Error
	return payments, err
}

// GetPaymentsByDateRange retrieves payments within a date range
func (r *paymentRepository) GetPaymentsByDateRange(startDate, endDate time.Time, limit, offset int) ([]*models.Payment, error) {
	var payments []*models.Payment
	err := r.db.Preload("Transactions").Preload("Refunds").
		Where("created_at BETWEEN ? AND ?", startDate, endDate).
		Order("created_at DESC").
		Limit(limit).Offset(offset).
		Find(&payments).Error
	return payments, err
}

// GetPaymentStats calculates payment statistics
func (r *paymentRepository) GetPaymentStats(userID *uuid.UUID, startDate, endDate time.Time) (*PaymentStats, error) {
	var stats PaymentStats
	
	query := r.db.Model(&models.Payment{}).Where("created_at BETWEEN ? AND ?", startDate, endDate)
	if userID != nil {
		query = query.Where("user_id = ?", *userID)
	}
	
	// Total payments and amount
	err := query.Select("COUNT(*) as total_payments, COALESCE(SUM(amount), 0) as total_amount").
		Scan(&stats).Error
	if err != nil {
		return nil, err
	}
	
	// Successful payments
	err = query.Where("status = ?", models.PaymentStatusCompleted).
		Select("COUNT(*) as successful_payments").
		Scan(&stats).Error
	if err != nil {
		return nil, err
	}
	
	// Failed payments
	err = query.Where("status = ?", models.PaymentStatusFailed).
		Select("COUNT(*) as failed_payments").
		Scan(&stats).Error
	if err != nil {
		return nil, err
	}
	
	// Pending payments
	err = query.Where("status IN ?", []models.PaymentStatus{
		models.PaymentStatusPending, models.PaymentStatusProcessing,
	}).Select("COUNT(*) as pending_payments").
		Scan(&stats).Error
	if err != nil {
		return nil, err
	}
	
	// Refund statistics
	refundQuery := r.db.Model(&models.Refund{}).
		Joins("JOIN payments ON refunds.payment_id = payments.id").
		Where("refunds.status = ? AND payments.created_at BETWEEN ? AND ?", 
			models.RefundStatusSucceeded, startDate, endDate)
	
	if userID != nil {
		refundQuery = refundQuery.Where("payments.user_id = ?", *userID)
	}
	
	err = refundQuery.Select("COUNT(*) as total_refunds, COALESCE(SUM(refunds.amount), 0) as refund_amount").
		Scan(&stats).Error
	if err != nil {
		return nil, err
	}
	
	// Calculate average amount
	if stats.TotalPayments > 0 {
		stats.AverageAmount = float64(stats.TotalAmount) / float64(stats.TotalPayments)
	}
	
	return &stats, nil
}

// CreateTransaction creates a new transaction record
func (r *paymentRepository) CreateTransaction(transaction *models.Transaction) error {
	return r.db.Create(transaction).Error
}

// GetTransactionsByPaymentID retrieves transactions for a payment
func (r *paymentRepository) GetTransactionsByPaymentID(paymentID uuid.UUID) ([]*models.Transaction, error) {
	var transactions []*models.Transaction
	err := r.db.Where("payment_id = ?", paymentID).
		Order("created_at DESC").
		Find(&transactions).Error
	return transactions, err
}

// UpdateTransactionStatus updates transaction status
func (r *paymentRepository) UpdateTransactionStatus(id uuid.UUID, status models.TransactionStatus) error {
	updates := map[string]interface{}{
		"status":     status,
		"updated_at": time.Now().UTC(),
	}
	
	if status == models.TransactionStatusSucceeded || status == models.TransactionStatusFailed {
		updates["processed_at"] = time.Now().UTC()
	}
	
	return r.db.Model(&models.Transaction{}).Where("id = ?", id).Updates(updates).Error
}

// CreateRefund creates a new refund record
func (r *paymentRepository) CreateRefund(refund *models.Refund) error {
	return r.db.Create(refund).Error
}

// GetRefundsByPaymentID retrieves refunds for a payment
func (r *paymentRepository) GetRefundsByPaymentID(paymentID uuid.UUID) ([]*models.Refund, error) {
	var refunds []*models.Refund
	err := r.db.Where("payment_id = ?", paymentID).
		Order("created_at DESC").
		Find(&refunds).Error
	return refunds, err
}

// UpdateRefundStatus updates refund status
func (r *paymentRepository) UpdateRefundStatus(id uuid.UUID, status models.RefundStatus) error {
	updates := map[string]interface{}{
		"status":     status,
		"updated_at": time.Now().UTC(),
	}
	
	if status == models.RefundStatusSucceeded || status == models.RefundStatusFailed {
		updates["processed_at"] = time.Now().UTC()
	}
	
	return r.db.Model(&models.Refund{}).Where("id = ?", id).Updates(updates).Error
}

// CreatePaymentCard creates a new payment card record
func (r *paymentRepository) CreatePaymentCard(card *models.PaymentCard) error {
	return r.db.Create(card).Error
}

// GetPaymentCardsByUserID retrieves payment cards for a user
func (r *paymentRepository) GetPaymentCardsByUserID(userID uuid.UUID) ([]*models.PaymentCard, error) {
	var cards []*models.PaymentCard
	err := r.db.Where("user_id = ?", userID).
		Order("is_default DESC, created_at DESC").
		Find(&cards).Error
	return cards, err
}

// GetPaymentCardByID retrieves a payment card by ID
func (r *paymentRepository) GetPaymentCardByID(id uuid.UUID) (*models.PaymentCard, error) {
	var card models.PaymentCard
	err := r.db.First(&card, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &card, nil
}

// UpdatePaymentCard updates a payment card
func (r *paymentRepository) UpdatePaymentCard(card *models.PaymentCard) error {
	return r.db.Save(card).Error
}

// DeletePaymentCard soft deletes a payment card
func (r *paymentRepository) DeletePaymentCard(id uuid.UUID) error {
	return r.db.Delete(&models.PaymentCard{}, "id = ?", id).Error
}

// SetDefaultPaymentCard sets a card as default and unsets others
func (r *paymentRepository) SetDefaultPaymentCard(userID, cardID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// Unset all cards as default for the user
		if err := tx.Model(&models.PaymentCard{}).
			Where("user_id = ?", userID).
			Update("is_default", false).Error; err != nil {
			return err
		}
		
		// Set the specified card as default
		return tx.Model(&models.PaymentCard{}).
			Where("id = ? AND user_id = ?", cardID, userID).
			Update("is_default", true).Error
	})
}

// CreateWebhook creates a new webhook record
func (r *paymentRepository) CreateWebhook(webhook *models.PaymentWebhook) error {
	return r.db.Create(webhook).Error
}

// GetUnprocessedWebhooks retrieves unprocessed webhooks
func (r *paymentRepository) GetUnprocessedWebhooks(limit int) ([]*models.PaymentWebhook, error) {
	var webhooks []*models.PaymentWebhook
	err := r.db.Where("processed = ? AND failure_count < ?", false, 5).
		Order("created_at ASC").
		Limit(limit).
		Find(&webhooks).Error
	return webhooks, err
}

// MarkWebhookProcessed marks a webhook as processed
func (r *paymentRepository) MarkWebhookProcessed(id uuid.UUID) error {
	return r.db.Model(&models.PaymentWebhook{}).
		Where("id = ?", id).
		Updates(map[string]interface{}{
			"processed":    true,
			"processed_at": time.Now().UTC(),
			"updated_at":   time.Now().UTC(),
		}).Error
}

// IncrementWebhookFailureCount increments the failure count for a webhook
func (r *paymentRepository) IncrementWebhookFailureCount(id uuid.UUID, failureReason string) error {
	return r.db.Model(&models.PaymentWebhook{}).
		Where("id = ?", id).
		Updates(map[string]interface{}{
			"failure_count": gorm.Expr("failure_count + 1"),
			"last_failure":  failureReason,
			"updated_at":    time.Now().UTC(),
		}).Error
}