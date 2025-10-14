package handlers

import (
	"context"
	"fmt"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/graphql-go/graphql"
	"github.com/payment-service/internal/models"
	"github.com/payment-service/internal/service"
)

// GraphQLHandler handles GraphQL requests
type GraphQLHandler struct {
	paymentService service.PaymentService
	schema         graphql.Schema
}

// NewGraphQLHandler creates a new GraphQL handler
func NewGraphQLHandler(paymentService service.PaymentService) (*GraphQLHandler, error) {
	handler := &GraphQLHandler{
		paymentService: paymentService,
	}

	schema, err := handler.createSchema()
	if err != nil {
		return nil, fmt.Errorf("failed to create GraphQL schema: %w", err)
	}

	handler.schema = schema
	return handler, nil
}

// GetSchema returns the GraphQL schema
func (h *GraphQLHandler) GetSchema() graphql.Schema {
	return h.schema
}

// createSchema creates the GraphQL schema
func (h *GraphQLHandler) createSchema() (graphql.Schema, error) {
	// Define custom scalar types
	dateTimeType := graphql.NewScalar(graphql.ScalarConfig{
		Name:        "DateTime",
		Description: "DateTime scalar type",
		Serialize: func(value interface{}) interface{} {
			switch v := value.(type) {
			case time.Time:
				return v.Format(time.RFC3339)
			case *time.Time:
				if v != nil {
					return v.Format(time.RFC3339)
				}
				return nil
			default:
				return nil
			}
		},
		ParseValue: func(value interface{}) interface{} {
			switch v := value.(type) {
			case string:
				t, err := time.Parse(time.RFC3339, v)
				if err != nil {
					return nil
				}
				return t
			default:
				return nil
			}
		},
		ParseLiteral: func(valueAST graphql.Value) interface{} {
			switch valueAST := valueAST.(type) {
			case *graphql.StringValue:
				t, err := time.Parse(time.RFC3339, valueAST.Value)
				if err != nil {
					return nil
				}
				return t
			default:
				return nil
			}
		},
	})

	// Define enums
	paymentStatusEnum := graphql.NewEnum(graphql.EnumConfig{
		Name:        "PaymentStatus",
		Description: "Payment status enumeration",
		Values: graphql.EnumValueConfigMap{
			"PENDING":    &graphql.EnumValueConfig{Value: models.PaymentStatusPending},
			"PROCESSING": &graphql.EnumValueConfig{Value: models.PaymentStatusProcessing},
			"COMPLETED":  &graphql.EnumValueConfig{Value: models.PaymentStatusCompleted},
			"FAILED":     &graphql.EnumValueConfig{Value: models.PaymentStatusFailed},
			"CANCELLED":  &graphql.EnumValueConfig{Value: models.PaymentStatusCancelled},
			"REFUNDED":   &graphql.EnumValueConfig{Value: models.PaymentStatusRefunded},
		},
	})

	paymentMethodEnum := graphql.NewEnum(graphql.EnumConfig{
		Name:        "PaymentMethod",
		Description: "Payment method enumeration",
		Values: graphql.EnumValueConfigMap{
			"CREDIT_CARD":  &graphql.EnumValueConfig{Value: models.PaymentMethodCreditCard},
			"DEBIT_CARD":   &graphql.EnumValueConfig{Value: models.PaymentMethodDebitCard},
			"BANK_TRANSFER": &graphql.EnumValueConfig{Value: models.PaymentMethodBankTransfer},
			"DIGITAL_WALLET": &graphql.EnumValueConfig{Value: models.PaymentMethodDigitalWallet},
		},
	})

	currencyEnum := graphql.NewEnum(graphql.EnumConfig{
		Name:        "Currency",
		Description: "Currency enumeration",
		Values: graphql.EnumValueConfigMap{
			"USD": &graphql.EnumValueConfig{Value: models.CurrencyUSD},
			"EUR": &graphql.EnumValueConfig{Value: models.CurrencyEUR},
			"GBP": &graphql.EnumValueConfig{Value: models.CurrencyGBP},
			"JPY": &graphql.EnumValueConfig{Value: models.CurrencyJPY},
		},
	})

	refundStatusEnum := graphql.NewEnum(graphql.EnumConfig{
		Name:        "RefundStatus",
		Description: "Refund status enumeration",
		Values: graphql.EnumValueConfigMap{
			"PENDING":   &graphql.EnumValueConfig{Value: models.RefundStatusPending},
			"SUCCEEDED": &graphql.EnumValueConfig{Value: models.RefundStatusSucceeded},
			"FAILED":    &graphql.EnumValueConfig{Value: models.RefundStatusFailed},
		},
	})

	// Define object types
	transactionType := graphql.NewObject(graphql.ObjectConfig{
		Name:        "Transaction",
		Description: "Payment transaction",
		Fields: graphql.Fields{
			"id": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Transaction ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return transaction.ID.String(), nil
					}
					return nil, nil
				},
			},
			"paymentId": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Payment ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return transaction.PaymentID.String(), nil
					}
					return nil, nil
				},
			},
			"type": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Transaction type",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return string(transaction.Type), nil
					}
					return nil, nil
				},
			},
			"status": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Transaction status",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return string(transaction.Status), nil
					}
					return nil, nil
				},
			},
			"amount": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Transaction amount in cents",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return int(transaction.Amount), nil
					}
					return nil, nil
				},
			},
			"currency": &graphql.Field{
				Type:        graphql.NewNonNull(currencyEnum),
				Description: "Transaction currency",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return transaction.Currency, nil
					}
					return nil, nil
				},
			},
			"processorFee": &graphql.Field{
				Type:        graphql.Int,
				Description: "Processor fee in cents",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						if transaction.ProcessorFee != nil {
							return int(*transaction.ProcessorFee), nil
						}
					}
					return nil, nil
				},
			},
			"netAmount": &graphql.Field{
				Type:        graphql.Int,
				Description: "Net amount after fees in cents",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						if transaction.NetAmount != nil {
							return int(*transaction.NetAmount), nil
						}
					}
					return nil, nil
				},
			},
			"createdAt": &graphql.Field{
				Type:        graphql.NewNonNull(dateTimeType),
				Description: "Transaction creation time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return transaction.CreatedAt, nil
					}
					return nil, nil
				},
			},
			"processedAt": &graphql.Field{
				Type:        dateTimeType,
				Description: "Transaction processing time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if transaction, ok := p.Source.(*models.Transaction); ok {
						return transaction.ProcessedAt, nil
					}
					return nil, nil
				},
			},
		},
	})

	refundType := graphql.NewObject(graphql.ObjectConfig{
		Name:        "Refund",
		Description: "Payment refund",
		Fields: graphql.Fields{
			"id": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Refund ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.ID.String(), nil
					}
					return nil, nil
				},
			},
			"paymentId": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Payment ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.PaymentID.String(), nil
					}
					return nil, nil
				},
			},
			"amount": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Refund amount in cents",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return int(refund.Amount), nil
					}
					return nil, nil
				},
			},
			"currency": &graphql.Field{
				Type:        graphql.NewNonNull(currencyEnum),
				Description: "Refund currency",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.Currency, nil
					}
					return nil, nil
				},
			},
			"status": &graphql.Field{
				Type:        graphql.NewNonNull(refundStatusEnum),
				Description: "Refund status",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.Status, nil
					}
					return nil, nil
				},
			},
			"reason": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Refund reason",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.Reason, nil
					}
					return nil, nil
				},
			},
			"description": &graphql.Field{
				Type:        graphql.String,
				Description: "Refund description",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.Description, nil
					}
					return nil, nil
				},
			},
			"createdAt": &graphql.Field{
				Type:        graphql.NewNonNull(dateTimeType),
				Description: "Refund creation time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.CreatedAt, nil
					}
					return nil, nil
				},
			},
			"processedAt": &graphql.Field{
				Type:        dateTimeType,
				Description: "Refund processing time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if refund, ok := p.Source.(*models.Refund); ok {
						return refund.ProcessedAt, nil
					}
					return nil, nil
				},
			},
		},
	})

	paymentCardType := graphql.NewObject(graphql.ObjectConfig{
		Name:        "PaymentCard",
		Description: "Payment card information",
		Fields: graphql.Fields{
			"id": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Card ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.ID.String(), nil
					}
					return nil, nil
				},
			},
			"userId": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "User ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.UserID.String(), nil
					}
					return nil, nil
				},
			},
			"last4": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Last 4 digits of card",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.Last4, nil
					}
					return nil, nil
				},
			},
			"brand": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Card brand",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.Brand, nil
					}
					return nil, nil
				},
			},
			"expMonth": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Expiration month",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.ExpMonth, nil
					}
					return nil, nil
				},
			},
			"expYear": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Expiration year",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.ExpYear, nil
					}
					return nil, nil
				},
			},
			"isDefault": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.Boolean),
				Description: "Whether this is the default payment method",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.IsDefault, nil
					}
					return nil, nil
				},
			},
			"createdAt": &graphql.Field{
				Type:        graphql.NewNonNull(dateTimeType),
				Description: "Card creation time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if card, ok := p.Source.(*models.PaymentCard); ok {
						return card.CreatedAt, nil
					}
					return nil, nil
				},
			},
		},
	})

	paymentType := graphql.NewObject(graphql.ObjectConfig{
		Name:        "Payment",
		Description: "Payment information",
		Fields: graphql.Fields{
			"id": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Payment ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.ID.String(), nil
					}
					return nil, nil
				},
			},
			"orderId": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Order ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.OrderID.String(), nil
					}
					return nil, nil
				},
			},
			"userId": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "User ID",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.UserID.String(), nil
					}
					return nil, nil
				},
			},
			"amount": &graphql.Field{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Payment amount in cents",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return int(payment.Amount), nil
					}
					return nil, nil
				},
			},
			"currency": &graphql.Field{
				Type:        graphql.NewNonNull(currencyEnum),
				Description: "Payment currency",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.Currency, nil
					}
					return nil, nil
				},
			},
			"status": &graphql.Field{
				Type:        graphql.NewNonNull(paymentStatusEnum),
				Description: "Payment status",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.Status, nil
					}
					return nil, nil
				},
			},
			"paymentMethod": &graphql.Field{
				Type:        graphql.NewNonNull(paymentMethodEnum),
				Description: "Payment method",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.PaymentMethod, nil
					}
					return nil, nil
				},
			},
			"description": &graphql.Field{
				Type:        graphql.String,
				Description: "Payment description",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.Description, nil
					}
					return nil, nil
				},
			},
			"failureReason": &graphql.Field{
				Type:        graphql.String,
				Description: "Failure reason if payment failed",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.FailureReason, nil
					}
					return nil, nil
				},
			},
			"createdAt": &graphql.Field{
				Type:        graphql.NewNonNull(dateTimeType),
				Description: "Payment creation time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.CreatedAt, nil
					}
					return nil, nil
				},
			},
			"processedAt": &graphql.Field{
				Type:        dateTimeType,
				Description: "Payment processing time",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.ProcessedAt, nil
					}
					return nil, nil
				},
			},
			"transactions": &graphql.Field{
				Type:        graphql.NewList(transactionType),
				Description: "Payment transactions",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						return payment.Transactions, nil
					}
					return nil, nil
				},
			},
			"refunds": &graphql.Field{
				Type:        graphql.NewList(refundType),
				Description: "Payment refunds",
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					if payment, ok := p.Source.(*models.Payment); ok {
						refunds, err := h.paymentService.GetPaymentRefunds(payment.ID)
						if err != nil {
							return nil, err
						}
						return refunds, nil
					}
					return nil, nil
				},
			},
		},
	})

	// Define input types
	createPaymentInput := graphql.NewInputObject(graphql.InputObjectConfig{
		Name:        "CreatePaymentInput",
		Description: "Input for creating a payment",
		Fields: graphql.InputObjectConfigFieldMap{
			"orderId": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Order ID",
			},
			"userId": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "User ID",
			},
			"amount": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Payment amount in cents",
			},
			"currency": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(currencyEnum),
				Description: "Payment currency",
			},
			"paymentMethod": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(paymentMethodEnum),
				Description: "Payment method",
			},
			"description": &graphql.InputObjectFieldConfig{
				Type:        graphql.String,
				Description: "Payment description",
			},
			"autoCapture": &graphql.InputObjectFieldConfig{
				Type:        graphql.Boolean,
				Description: "Whether to auto-capture the payment",
			},
		},
	})

	createRefundInput := graphql.NewInputObject(graphql.InputObjectConfig{
		Name:        "CreateRefundInput",
		Description: "Input for creating a refund",
		Fields: graphql.InputObjectConfigFieldMap{
			"paymentId": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Payment ID",
			},
			"amount": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(graphql.Int),
				Description: "Refund amount in cents",
			},
			"reason": &graphql.InputObjectFieldConfig{
				Type:        graphql.NewNonNull(graphql.String),
				Description: "Refund reason",
			},
			"description": &graphql.InputObjectFieldConfig{
				Type:        graphql.String,
				Description: "Refund description",
			},
		},
	})

	// Define Query type
	queryType := graphql.NewObject(graphql.ObjectConfig{
		Name:        "Query",
		Description: "Root query type",
		Fields: graphql.Fields{
			"payment": &graphql.Field{
				Type:        paymentType,
				Description: "Get payment by ID",
				Args: graphql.FieldConfigArgument{
					"id": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "Payment ID",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					id, err := uuid.Parse(p.Args["id"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid payment ID: %w", err)
					}
					return h.paymentService.GetPayment(id)
				},
			},
			"paymentByOrderId": &graphql.Field{
				Type:        paymentType,
				Description: "Get payment by order ID",
				Args: graphql.FieldConfigArgument{
					"orderId": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "Order ID",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					orderID, err := uuid.Parse(p.Args["orderId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid order ID: %w", err)
					}
					return h.paymentService.GetPaymentByOrderID(orderID)
				},
			},
			"userPayments": &graphql.Field{
				Type:        graphql.NewList(paymentType),
				Description: "Get payments for a user",
				Args: graphql.FieldConfigArgument{
					"userId": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "User ID",
					},
					"limit": &graphql.ArgumentConfig{
						Type:         graphql.Int,
						Description:  "Number of payments to return",
						DefaultValue: 10,
					},
					"offset": &graphql.ArgumentConfig{
						Type:         graphql.Int,
						Description:  "Number of payments to skip",
						DefaultValue: 0,
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					userID, err := uuid.Parse(p.Args["userId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid user ID: %w", err)
					}
					
					limit := p.Args["limit"].(int)
					offset := p.Args["offset"].(int)
					
					return h.paymentService.GetUserPayments(userID, limit, offset)
				},
			},
			"userPaymentMethods": &graphql.Field{
				Type:        graphql.NewList(paymentCardType),
				Description: "Get payment methods for a user",
				Args: graphql.FieldConfigArgument{
					"userId": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "User ID",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					userID, err := uuid.Parse(p.Args["userId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid user ID: %w", err)
					}
					return h.paymentService.GetUserPaymentMethods(userID)
				},
			},
		},
	})

	// Define Mutation type
	mutationType := graphql.NewObject(graphql.ObjectConfig{
		Name:        "Mutation",
		Description: "Root mutation type",
		Fields: graphql.Fields{
			"createPayment": &graphql.Field{
				Type:        paymentType,
				Description: "Create a new payment",
				Args: graphql.FieldConfigArgument{
					"input": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(createPaymentInput),
						Description: "Payment creation input",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					input := p.Args["input"].(map[string]interface{})
					
					orderID, err := uuid.Parse(input["orderId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid order ID: %w", err)
					}
					
					userID, err := uuid.Parse(input["userId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid user ID: %w", err)
					}
					
					amount := int64(input["amount"].(int))
					currency := models.Currency(input["currency"].(string))
					paymentMethod := models.PaymentMethod(input["paymentMethod"].(string))
					
					req := services.CreatePaymentRequest{
						OrderID:       orderID,
						UserID:        userID,
						Amount:        amount,
						Currency:      currency,
						PaymentMethod: paymentMethod,
						AutoCapture:   true, // Default to true
					}
					
					if desc, ok := input["description"]; ok && desc != nil {
						req.Description = desc.(string)
					}
					
					if autoCapture, ok := input["autoCapture"]; ok && autoCapture != nil {
						req.AutoCapture = autoCapture.(bool)
					}
					
					return h.paymentService.CreatePayment(req)
				},
			},
			"processPayment": &graphql.Field{
				Type:        paymentType,
				Description: "Process a payment",
				Args: graphql.FieldConfigArgument{
					"paymentId": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "Payment ID",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					paymentID, err := uuid.Parse(p.Args["paymentId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid payment ID: %w", err)
					}
					return h.paymentService.ProcessPayment(paymentID)
				},
			},
			"cancelPayment": &graphql.Field{
				Type:        graphql.Boolean,
				Description: "Cancel a payment",
				Args: graphql.FieldConfigArgument{
					"paymentId": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "Payment ID",
					},
					"reason": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(graphql.String),
						Description: "Cancellation reason",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					paymentID, err := uuid.Parse(p.Args["paymentId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid payment ID: %w", err)
					}
					
					reason := p.Args["reason"].(string)
					err = h.paymentService.CancelPayment(paymentID, reason)
					return err == nil, err
				},
			},
			"createRefund": &graphql.Field{
				Type:        refundType,
				Description: "Create a refund",
				Args: graphql.FieldConfigArgument{
					"input": &graphql.ArgumentConfig{
						Type:        graphql.NewNonNull(createRefundInput),
						Description: "Refund creation input",
					},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					input := p.Args["input"].(map[string]interface{})
					
					paymentID, err := uuid.Parse(input["paymentId"].(string))
					if err != nil {
						return nil, fmt.Errorf("invalid payment ID: %w", err)
					}
					
					amount := int64(input["amount"].(int))
					reason := input["reason"].(string)
					
					req := services.CreateRefundRequest{
						PaymentID: paymentID,
						Amount:    amount,
						Reason:    reason,
					}
					
					if desc, ok := input["description"]; ok && desc != nil {
						req.Description = desc.(string)
					}
					
					return h.paymentService.CreateRefund(req)
				},
			},
		},
	})

	// Create schema
	return graphql.NewSchema(graphql.SchemaConfig{
		Query:    queryType,
		Mutation: mutationType,
	})
}

// ExecuteQuery executes a GraphQL query
func (h *GraphQLHandler) ExecuteQuery(ctx context.Context, query string, variables map[string]interface{}) *graphql.Result {
	return graphql.Do(graphql.Params{
		Schema:         h.schema,
		RequestString:  query,
		VariableValues: variables,
		Context:        ctx,
	})
}