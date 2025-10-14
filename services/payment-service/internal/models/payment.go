package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// PaymentStatus represents the status of a payment
type PaymentStatus string

const (
	PaymentStatusPending   PaymentStatus = "pending"
	PaymentStatusProcessing PaymentStatus = "processing"
	PaymentStatusCompleted PaymentStatus = "completed"
	PaymentStatusFailed    PaymentStatus = "failed"
	PaymentStatusCancelled PaymentStatus = "cancelled"
	PaymentStatusRefunded  PaymentStatus = "refunded"
)

// PaymentMethod represents the payment method used
type PaymentMethod string

const (
	PaymentMethodCreditCard PaymentMethod = "credit_card"
	PaymentMethodDebitCard  PaymentMethod = "debit_card"
	PaymentMethodPayPal     PaymentMethod = "paypal"
	PaymentMethodBankTransfer PaymentMethod = "bank_transfer"
	PaymentMethodCrypto     PaymentMethod = "crypto"
)

// Currency represents supported currencies
type Currency string

const (
	CurrencyUSD Currency = "USD"
	CurrencyEUR Currency = "EUR"
	CurrencyGBP Currency = "GBP"
	CurrencyJPY Currency = "JPY"
	CurrencyCAD Currency = "CAD"
	CurrencyAUD Currency = "AUD"
)

// Payment represents a payment record
type Payment struct {
	ID                uuid.UUID     `json:"id" gorm:"type:uuid;primary_key;default:gen_random_uuid()"`
	OrderID           uuid.UUID     `json:"order_id" gorm:"type:uuid;not null;index"`
	UserID            uuid.UUID     `json:"user_id" gorm:"type:uuid;not null;index"`
	Amount            int64         `json:"amount" gorm:"not null"` // Amount in cents
	Currency          Currency      `json:"currency" gorm:"type:varchar(3);not null"`
	Status            PaymentStatus `json:"status" gorm:"type:varchar(20);not null;index"`
	PaymentMethod     PaymentMethod `json:"payment_method" gorm:"type:varchar(20);not null"`
	PaymentIntentID   string        `json:"payment_intent_id" gorm:"type:varchar(255);unique"`
	ExternalPaymentID string        `json:"external_payment_id" gorm:"type:varchar(255);index"`
	Description       string        `json:"description" gorm:"type:text"`
	Metadata          string        `json:"metadata" gorm:"type:jsonb"` // JSON metadata
	FailureReason     string        `json:"failure_reason" gorm:"type:text"`
	ProcessedAt       *time.Time    `json:"processed_at"`
	CreatedAt         time.Time     `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt         time.Time     `json:"updated_at" gorm:"autoUpdateTime"`
	DeletedAt         gorm.DeletedAt `json:"deleted_at" gorm:"index"`

	// Relationships
	Transactions []Transaction `json:"transactions" gorm:"foreignKey:PaymentID"`
	Refunds      []Refund      `json:"refunds" gorm:"foreignKey:PaymentID"`
}

// TransactionType represents the type of transaction
type TransactionType string

const (
	TransactionTypeCharge  TransactionType = "charge"
	TransactionTypeRefund  TransactionType = "refund"
	TransactionTypePartialRefund TransactionType = "partial_refund"
	TransactionTypeCapture TransactionType = "capture"
	TransactionTypeVoid    TransactionType = "void"
)

// TransactionStatus represents the status of a transaction
type TransactionStatus string

const (
	TransactionStatusPending   TransactionStatus = "pending"
	TransactionStatusSucceeded TransactionStatus = "succeeded"
	TransactionStatusFailed    TransactionStatus = "failed"
	TransactionStatusCancelled TransactionStatus = "cancelled"
)

// Transaction represents a payment transaction
type Transaction struct {
	ID                uuid.UUID         `json:"id" gorm:"type:uuid;primary_key;default:gen_random_uuid()"`
	PaymentID         uuid.UUID         `json:"payment_id" gorm:"type:uuid;not null;index"`
	Type              TransactionType   `json:"type" gorm:"type:varchar(20);not null"`
	Status            TransactionStatus `json:"status" gorm:"type:varchar(20);not null;index"`
	Amount            int64             `json:"amount" gorm:"not null"` // Amount in cents
	Currency          Currency          `json:"currency" gorm:"type:varchar(3);not null"`
	ExternalTxnID     string            `json:"external_txn_id" gorm:"type:varchar(255);index"`
	GatewayResponse   string            `json:"gateway_response" gorm:"type:jsonb"` // JSON response from gateway
	ProcessorFee      int64             `json:"processor_fee"` // Fee in cents
	NetAmount         int64             `json:"net_amount"` // Net amount after fees
	FailureCode       string            `json:"failure_code" gorm:"type:varchar(50)"`
	FailureMessage    string            `json:"failure_message" gorm:"type:text"`
	ProcessedAt       *time.Time        `json:"processed_at"`
	CreatedAt         time.Time         `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt         time.Time         `json:"updated_at" gorm:"autoUpdateTime"`

	// Relationships
	Payment *Payment `json:"payment" gorm:"foreignKey:PaymentID"`
}

// RefundStatus represents the status of a refund
type RefundStatus string

const (
	RefundStatusPending   RefundStatus = "pending"
	RefundStatusProcessing RefundStatus = "processing"
	RefundStatusSucceeded RefundStatus = "succeeded"
	RefundStatusFailed    RefundStatus = "failed"
	RefundStatusCancelled RefundStatus = "cancelled"
)

// Refund represents a payment refund
type Refund struct {
	ID              uuid.UUID    `json:"id" gorm:"type:uuid;primary_key;default:gen_random_uuid()"`
	PaymentID       uuid.UUID    `json:"payment_id" gorm:"type:uuid;not null;index"`
	Amount          int64        `json:"amount" gorm:"not null"` // Amount in cents
	Currency        Currency     `json:"currency" gorm:"type:varchar(3);not null"`
	Status          RefundStatus `json:"status" gorm:"type:varchar(20);not null;index"`
	Reason          string       `json:"reason" gorm:"type:varchar(255)"`
	Description     string       `json:"description" gorm:"type:text"`
	ExternalRefundID string      `json:"external_refund_id" gorm:"type:varchar(255);index"`
	FailureReason   string       `json:"failure_reason" gorm:"type:text"`
	ProcessedAt     *time.Time   `json:"processed_at"`
	CreatedAt       time.Time    `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt       time.Time    `json:"updated_at" gorm:"autoUpdateTime"`

	// Relationships
	Payment *Payment `json:"payment" gorm:"foreignKey:PaymentID"`
}

// PaymentCard represents payment card information (PCI compliant - no sensitive data)
type PaymentCard struct {
	ID           uuid.UUID `json:"id" gorm:"type:uuid;primary_key;default:gen_random_uuid()"`
	UserID       uuid.UUID `json:"user_id" gorm:"type:uuid;not null;index"`
	Last4        string    `json:"last4" gorm:"type:varchar(4);not null"`
	Brand        string    `json:"brand" gorm:"type:varchar(20);not null"` // visa, mastercard, etc.
	ExpMonth     int       `json:"exp_month" gorm:"not null"`
	ExpYear      int       `json:"exp_year" gorm:"not null"`
	Fingerprint  string    `json:"fingerprint" gorm:"type:varchar(255);index"` // Unique card identifier
	Country      string    `json:"country" gorm:"type:varchar(2)"`
	Funding      string    `json:"funding" gorm:"type:varchar(20)"` // credit, debit, prepaid
	TokenID      string    `json:"token_id" gorm:"type:varchar(255);unique"` // Gateway token
	IsDefault    bool      `json:"is_default" gorm:"default:false"`
	CreatedAt    time.Time `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt    time.Time `json:"updated_at" gorm:"autoUpdateTime"`
	DeletedAt    gorm.DeletedAt `json:"deleted_at" gorm:"index"`
}

// PaymentWebhook represents webhook events from payment gateways
type PaymentWebhook struct {
	ID            uuid.UUID `json:"id" gorm:"type:uuid;primary_key;default:gen_random_uuid()"`
	EventID       string    `json:"event_id" gorm:"type:varchar(255);unique;not null"`
	EventType     string    `json:"event_type" gorm:"type:varchar(100);not null;index"`
	PaymentID     *uuid.UUID `json:"payment_id" gorm:"type:uuid;index"`
	Data          string    `json:"data" gorm:"type:jsonb;not null"` // JSON webhook data
	Processed     bool      `json:"processed" gorm:"default:false;index"`
	ProcessedAt   *time.Time `json:"processed_at"`
	FailureCount  int       `json:"failure_count" gorm:"default:0"`
	LastFailure   string    `json:"last_failure" gorm:"type:text"`
	CreatedAt     time.Time `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt     time.Time `json:"updated_at" gorm:"autoUpdateTime"`
}

// Helper methods for Payment model

// IsCompleted checks if the payment is completed
func (p *Payment) IsCompleted() bool {
	return p.Status == PaymentStatusCompleted
}

// IsFailed checks if the payment has failed
func (p *Payment) IsFailed() bool {
	return p.Status == PaymentStatusFailed
}

// CanBeRefunded checks if the payment can be refunded
func (p *Payment) CanBeRefunded() bool {
	return p.Status == PaymentStatusCompleted
}

// GetAmountInDollars returns the amount in dollars (for USD)
func (p *Payment) GetAmountInDollars() float64 {
	return float64(p.Amount) / 100.0
}

// GetTotalRefunded returns the total amount refunded
func (p *Payment) GetTotalRefunded() int64 {
	var total int64
	for _, refund := range p.Refunds {
		if refund.Status == RefundStatusSucceeded {
			total += refund.Amount
		}
	}
	return total
}

// GetRefundableAmount returns the amount that can still be refunded
func (p *Payment) GetRefundableAmount() int64 {
	if !p.CanBeRefunded() {
		return 0
	}
	return p.Amount - p.GetTotalRefunded()
}

// Helper methods for Transaction model

// IsSuccessful checks if the transaction was successful
func (t *Transaction) IsSuccessful() bool {
	return t.Status == TransactionStatusSucceeded
}

// GetAmountInDollars returns the amount in dollars (for USD)
func (t *Transaction) GetAmountInDollars() float64 {
	return float64(t.Amount) / 100.0
}

// GetNetAmountInDollars returns the net amount in dollars (for USD)
func (t *Transaction) GetNetAmountInDollars() float64 {
	return float64(t.NetAmount) / 100.0
}

// Helper methods for Refund model

// IsSuccessful checks if the refund was successful
func (r *Refund) IsSuccessful() bool {
	return r.Status == RefundStatusSucceeded
}

// GetAmountInDollars returns the refund amount in dollars (for USD)
func (r *Refund) GetAmountInDollars() float64 {
	return float64(r.Amount) / 100.0
}