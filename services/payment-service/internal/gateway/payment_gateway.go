package gateway

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/payment-service/internal/config"
)

// PaymentGateway defines the interface for payment processing
type PaymentGateway interface {
	CreatePaymentIntent(req CreatePaymentIntentRequest) (*PaymentIntentResponse, error)
	CapturePayment(paymentIntentID string, amount int64) (*CaptureResponse, error)
	RefundPayment(paymentID string, amount int64, reason string) (*RefundResponse, error)
	GetPaymentStatus(paymentIntentID string) (*PaymentStatusResponse, error)
	CreateCustomer(req CreateCustomerRequest) (*CustomerResponse, error)
	AddPaymentMethod(customerID string, req AddPaymentMethodRequest) (*PaymentMethodResponse, error)
	DeletePaymentMethod(paymentMethodID string) error
	VerifyWebhookSignature(payload []byte, signature string) bool
}

// Request/Response structures

type CreatePaymentIntentRequest struct {
	Amount        int64             `json:"amount"`
	Currency      string            `json:"currency"`
	CustomerID    string            `json:"customer_id,omitempty"`
	PaymentMethod string            `json:"payment_method,omitempty"`
	Description   string            `json:"description,omitempty"`
	Metadata      map[string]string `json:"metadata,omitempty"`
	AutoCapture   bool              `json:"auto_capture"`
}

type PaymentIntentResponse struct {
	ID            string            `json:"id"`
	Amount        int64             `json:"amount"`
	Currency      string            `json:"currency"`
	Status        string            `json:"status"`
	ClientSecret  string            `json:"client_secret"`
	PaymentMethod string            `json:"payment_method,omitempty"`
	Description   string            `json:"description,omitempty"`
	Metadata      map[string]string `json:"metadata,omitempty"`
	CreatedAt     time.Time         `json:"created_at"`
}

type CaptureResponse struct {
	ID              string    `json:"id"`
	PaymentIntentID string    `json:"payment_intent_id"`
	Amount          int64     `json:"amount"`
	Currency        string    `json:"currency"`
	Status          string    `json:"status"`
	ProcessorFee    int64     `json:"processor_fee"`
	NetAmount       int64     `json:"net_amount"`
	CapturedAt      time.Time `json:"captured_at"`
}

type RefundResponse struct {
	ID              string    `json:"id"`
	PaymentID       string    `json:"payment_id"`
	Amount          int64     `json:"amount"`
	Currency        string    `json:"currency"`
	Status          string    `json:"status"`
	Reason          string    `json:"reason"`
	ProcessorFee    int64     `json:"processor_fee"`
	NetRefundAmount int64     `json:"net_refund_amount"`
	RefundedAt      time.Time `json:"refunded_at"`
}

type PaymentStatusResponse struct {
	ID            string            `json:"id"`
	Amount        int64             `json:"amount"`
	Currency      string            `json:"currency"`
	Status        string            `json:"status"`
	PaymentMethod string            `json:"payment_method,omitempty"`
	Description   string            `json:"description,omitempty"`
	Metadata      map[string]string `json:"metadata,omitempty"`
	CreatedAt     time.Time         `json:"created_at"`
	UpdatedAt     time.Time         `json:"updated_at"`
}

type CreateCustomerRequest struct {
	Email       string            `json:"email"`
	Name        string            `json:"name,omitempty"`
	Phone       string            `json:"phone,omitempty"`
	Description string            `json:"description,omitempty"`
	Metadata    map[string]string `json:"metadata,omitempty"`
}

type CustomerResponse struct {
	ID          string            `json:"id"`
	Email       string            `json:"email"`
	Name        string            `json:"name,omitempty"`
	Phone       string            `json:"phone,omitempty"`
	Description string            `json:"description,omitempty"`
	Metadata    map[string]string `json:"metadata,omitempty"`
	CreatedAt   time.Time         `json:"created_at"`
}

type AddPaymentMethodRequest struct {
	Type string                 `json:"type"`
	Card *CardPaymentMethod     `json:"card,omitempty"`
	Bank *BankPaymentMethod     `json:"bank,omitempty"`
}

type CardPaymentMethod struct {
	Number   string `json:"number"`
	ExpMonth int    `json:"exp_month"`
	ExpYear  int    `json:"exp_year"`
	CVC      string `json:"cvc"`
	Name     string `json:"name,omitempty"`
}

type BankPaymentMethod struct {
	AccountNumber string `json:"account_number"`
	RoutingNumber string `json:"routing_number"`
	AccountType   string `json:"account_type"`
	AccountName   string `json:"account_name"`
}

type PaymentMethodResponse struct {
	ID          string    `json:"id"`
	Type        string    `json:"type"`
	CustomerID  string    `json:"customer_id"`
	Last4       string    `json:"last4,omitempty"`
	Brand       string    `json:"brand,omitempty"`
	ExpMonth    int       `json:"exp_month,omitempty"`
	ExpYear     int       `json:"exp_year,omitempty"`
	Country     string    `json:"country,omitempty"`
	Funding     string    `json:"funding,omitempty"`
	Fingerprint string    `json:"fingerprint,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
}

// simulatedPaymentGateway implements PaymentGateway interface with simulated responses
type simulatedPaymentGateway struct {
	config     *config.Config
	httpClient *http.Client
}

// NewSimulatedPaymentGateway creates a new simulated payment gateway
func NewSimulatedPaymentGateway(cfg *config.Config) PaymentGateway {
	return &simulatedPaymentGateway{
		config: cfg,
		httpClient: &http.Client{
			Timeout: cfg.PaymentGateway.Timeout,
		},
	}
}

// CreatePaymentIntent creates a payment intent
func (g *simulatedPaymentGateway) CreatePaymentIntent(req CreatePaymentIntentRequest) (*PaymentIntentResponse, error) {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(500)+100))

	// Generate payment intent ID
	paymentIntentID := fmt.Sprintf("pi_%s", uuid.New().String()[:16])
	clientSecret := fmt.Sprintf("%s_secret_%s", paymentIntentID, uuid.New().String()[:8])

	// Simulate different outcomes based on amount
	var status string
	switch {
	case req.Amount < 100: // Less than $1.00
		status = "requires_payment_method"
	case req.Amount > 100000: // More than $1000.00
		status = "requires_confirmation"
	default:
		if req.AutoCapture {
			status = "succeeded"
		} else {
			status = "requires_capture"
		}
	}

	response := &PaymentIntentResponse{
		ID:            paymentIntentID,
		Amount:        req.Amount,
		Currency:      req.Currency,
		Status:        status,
		ClientSecret:  clientSecret,
		PaymentMethod: req.PaymentMethod,
		Description:   req.Description,
		Metadata:      req.Metadata,
		CreatedAt:     time.Now().UTC(),
	}

	return response, nil
}

// CapturePayment captures a payment
func (g *simulatedPaymentGateway) CapturePayment(paymentIntentID string, amount int64) (*CaptureResponse, error) {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(300)+100))

	// Simulate failure for certain amounts
	if amount%13 == 0 { // Simulate 1/13 failure rate
		return nil, fmt.Errorf("payment capture failed: insufficient funds")
	}

	// Calculate processor fee (2.9% + 30 cents)
	processorFee := int64(float64(amount)*0.029) + 30
	netAmount := amount - processorFee

	response := &CaptureResponse{
		ID:              fmt.Sprintf("ch_%s", uuid.New().String()[:16]),
		PaymentIntentID: paymentIntentID,
		Amount:          amount,
		Currency:        "USD",
		Status:          "succeeded",
		ProcessorFee:    processorFee,
		NetAmount:       netAmount,
		CapturedAt:      time.Now().UTC(),
	}

	return response, nil
}

// RefundPayment processes a refund
func (g *simulatedPaymentGateway) RefundPayment(paymentID string, amount int64, reason string) (*RefundResponse, error) {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(400)+150))

	// Simulate failure for certain conditions
	if amount > 50000 { // Simulate failure for large refunds
		return nil, fmt.Errorf("refund failed: amount exceeds daily limit")
	}

	// Calculate refund fee (usually no fee for refunds, but some processors charge)
	processorFee := int64(0) // Most processors don't charge for refunds
	netRefundAmount := amount - processorFee

	response := &RefundResponse{
		ID:              fmt.Sprintf("re_%s", uuid.New().String()[:16]),
		PaymentID:       paymentID,
		Amount:          amount,
		Currency:        "USD",
		Status:          "succeeded",
		Reason:          reason,
		ProcessorFee:    processorFee,
		NetRefundAmount: netRefundAmount,
		RefundedAt:      time.Now().UTC(),
	}

	return response, nil
}

// GetPaymentStatus retrieves payment status
func (g *simulatedPaymentGateway) GetPaymentStatus(paymentIntentID string) (*PaymentStatusResponse, error) {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(200)+50))

	// Simulate different statuses
	statuses := []string{"succeeded", "processing", "requires_action", "canceled"}
	status := statuses[rand.Intn(len(statuses))]

	response := &PaymentStatusResponse{
		ID:            paymentIntentID,
		Amount:        rand.Int63n(10000) + 1000, // Random amount between $10-$100
		Currency:      "USD",
		Status:        status,
		PaymentMethod: "card",
		Description:   "Simulated payment",
		Metadata:      map[string]string{"simulation": "true"},
		CreatedAt:     time.Now().Add(-time.Hour).UTC(),
		UpdatedAt:     time.Now().UTC(),
	}

	return response, nil
}

// CreateCustomer creates a customer
func (g *simulatedPaymentGateway) CreateCustomer(req CreateCustomerRequest) (*CustomerResponse, error) {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(300)+100))

	response := &CustomerResponse{
		ID:          fmt.Sprintf("cus_%s", uuid.New().String()[:16]),
		Email:       req.Email,
		Name:        req.Name,
		Phone:       req.Phone,
		Description: req.Description,
		Metadata:    req.Metadata,
		CreatedAt:   time.Now().UTC(),
	}

	return response, nil
}

// AddPaymentMethod adds a payment method to a customer
func (g *simulatedPaymentGateway) AddPaymentMethod(customerID string, req AddPaymentMethodRequest) (*PaymentMethodResponse, error) {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(400)+150))

	response := &PaymentMethodResponse{
		ID:         fmt.Sprintf("pm_%s", uuid.New().String()[:16]),
		Type:       req.Type,
		CustomerID: customerID,
		CreatedAt:  time.Now().UTC(),
	}

	// Add card-specific fields if it's a card payment method
	if req.Card != nil {
		response.Last4 = req.Card.Number[len(req.Card.Number)-4:]
		response.Brand = g.detectCardBrand(req.Card.Number)
		response.ExpMonth = req.Card.ExpMonth
		response.ExpYear = req.Card.ExpYear
		response.Country = "US"
		response.Funding = "credit"
		response.Fingerprint = g.generateFingerprint(req.Card.Number)
	}

	return response, nil
}

// DeletePaymentMethod deletes a payment method
func (g *simulatedPaymentGateway) DeletePaymentMethod(paymentMethodID string) error {
	// Simulate API call delay
	time.Sleep(time.Millisecond * time.Duration(rand.Intn(200)+50))

	// Simulate occasional failures
	if rand.Intn(20) == 0 { // 5% failure rate
		return fmt.Errorf("payment method deletion failed: method in use")
	}

	return nil
}

// VerifyWebhookSignature verifies webhook signature
func (g *simulatedPaymentGateway) VerifyWebhookSignature(payload []byte, signature string) bool {
	// Create HMAC signature
	mac := hmac.New(sha256.New, []byte(g.config.PaymentGateway.WebhookSecret))
	mac.Write(payload)
	expectedSignature := hex.EncodeToString(mac.Sum(nil))

	// Compare signatures
	return hmac.Equal([]byte(signature), []byte(expectedSignature))
}

// Helper methods

// detectCardBrand detects card brand from card number
func (g *simulatedPaymentGateway) detectCardBrand(cardNumber string) string {
	if len(cardNumber) < 4 {
		return "unknown"
	}

	firstFour := cardNumber[:4]
	switch {
	case firstFour[:1] == "4":
		return "visa"
	case firstFour[:2] == "51" || firstFour[:2] == "52" || firstFour[:2] == "53" || firstFour[:2] == "54" || firstFour[:2] == "55":
		return "mastercard"
	case firstFour[:2] == "34" || firstFour[:2] == "37":
		return "amex"
	case firstFour[:4] == "6011" || firstFour[:2] == "65":
		return "discover"
	default:
		return "unknown"
	}
}

// generateFingerprint generates a unique fingerprint for a card
func (g *simulatedPaymentGateway) generateFingerprint(cardNumber string) string {
	hash := sha256.Sum256([]byte(cardNumber))
	return hex.EncodeToString(hash[:])[:16]
}

// makeAPIRequest makes an HTTP request to the payment gateway (for real implementation)
func (g *simulatedPaymentGateway) makeAPIRequest(method, endpoint string, payload interface{}) (*http.Response, error) {
	var body io.Reader
	if payload != nil {
		jsonData, err := json.Marshal(payload)
		if err != nil {
			return nil, fmt.Errorf("failed to marshal request payload: %w", err)
		}
		body = bytes.NewBuffer(jsonData)
	}

	req, err := http.NewRequest(method, g.config.PaymentGateway.URL+endpoint, body)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	// Add headers
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+g.config.PaymentGateway.SecretKey)
	req.Header.Set("User-Agent", "payment-service/1.0")

	return g.httpClient.Do(req)
}

// WebhookEvent represents a webhook event from the payment gateway
type WebhookEvent struct {
	ID        string                 `json:"id"`
	Type      string                 `json:"type"`
	Data      map[string]interface{} `json:"data"`
	CreatedAt time.Time              `json:"created_at"`
}

// Common webhook event types
const (
	WebhookPaymentIntentSucceeded = "payment_intent.succeeded"
	WebhookPaymentIntentFailed    = "payment_intent.payment_failed"
	WebhookChargeSucceeded        = "charge.succeeded"
	WebhookChargeFailed           = "charge.failed"
	WebhookRefundCreated          = "refund.created"
	WebhookRefundSucceeded        = "refund.succeeded"
	WebhookRefundFailed           = "refund.failed"
	WebhookCustomerCreated        = "customer.created"
	WebhookPaymentMethodAttached  = "payment_method.attached"
	WebhookPaymentMethodDetached  = "payment_method.detached"
)