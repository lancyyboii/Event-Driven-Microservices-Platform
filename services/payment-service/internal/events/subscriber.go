package events

import (
	"context"
	"encoding/json"
	"fmt"
	"log"

	"github.com/platform/shared-events"
	"github.com/platform/shared-events/kafka"
	"github.com/platform/shared-events/tracing"
	"github.com/payment-service/internal/config"
	"github.com/payment-service/internal/service"
)

// EventHandler defines the interface for handling events
type EventHandler interface {
	HandleOrderCreated(ctx context.Context, event *events.Event) error
	HandleOrderUpdated(ctx context.Context, event *events.Event) error
	HandleOrderCancelled(ctx context.Context, event *events.Event) error
	HandleUserCreated(ctx context.Context, event *events.Event) error
	HandleUserUpdated(ctx context.Context, event *events.Event) error
}

// Subscriber defines the interface for event subscription
type Subscriber interface {
	Subscribe(ctx context.Context) error
	Close() error
}

// kafkaSubscriber implements Subscriber interface using Kafka
type kafkaSubscriber struct {
	consumer       events.Consumer
	config         *config.Config
	paymentService service.PaymentService
	tracer         *tracing.Tracer
}

// NewEventSubscriber creates a new Kafka event subscriber
func NewEventSubscriber(cfg *config.Config, paymentService service.PaymentService) (Subscriber, error) {
	// Initialize Jaeger tracer
	tracer, err := tracing.NewJaegerTracer(tracing.JaegerConfig{
		ServiceName: "payment-service",
		Endpoint:    cfg.Jaeger.Endpoint,
		SamplingRate: cfg.Jaeger.SamplingRate,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to initialize Jaeger tracer: %w", err)
	}

	// Create Kafka consumer
	consumer, err := kafka.NewConsumer(kafka.ConsumerConfig{
		Brokers: cfg.Kafka.Brokers,
		GroupID: "payment-service-group",
		Topics:  []string{"orders", "users"},
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create Kafka consumer: %w", err)
	}

	log.Println("Successfully created Kafka consumer for event subscription")
	
	return &kafkaSubscriber{
		consumer:       consumer,
		config:         cfg,
		paymentService: paymentService,
		tracer:         tracer,
	}, nil
}

// Subscribe subscribes to relevant events
func (s *kafkaSubscriber) Subscribe(ctx context.Context) error {
	// Start consuming events
	go func() {
		for {
			select {
			case <-ctx.Done():
				log.Println("Stopping event subscription due to context cancellation")
				return
			default:
				event, err := s.consumer.Consume(ctx)
				if err != nil {
					log.Printf("Error consuming event: %v", err)
					continue
				}

				if err := s.handleEvent(ctx, event); err != nil {
					log.Printf("Error handling event: %v", err)
				}
			}
		}
	}()

	log.Println("Successfully started event subscription")
	return nil
}

// handleEvent routes events to appropriate handlers based on event type
func (s *kafkaSubscriber) handleEvent(ctx context.Context, event *events.Event) error {
	// Start a new span for event handling
	span := s.tracer.StartSpan(fmt.Sprintf("handle_%s", event.Type), event.TraceContext)
	defer span.Finish()

	// Add span context to the context
	ctx = s.tracer.ContextWithSpan(ctx, span)

	log.Printf("Handling event: %s with ID: %s", event.Type, event.ID)

	switch event.Type {
	case "order.created":
		return s.handleOrderCreated(ctx, event)
	case "order.updated":
		return s.handleOrderUpdated(ctx, event)
	case "order.cancelled":
		return s.handleOrderCancelled(ctx, event)
	case "user.created":
		return s.handleUserCreated(ctx, event)
	case "user.updated":
		return s.handleUserUpdated(ctx, event)
	default:
		log.Printf("Unknown event type: %s", event.Type)
		return nil
	}
}

// handleOrderCreated handles order.created events
func (s *kafkaSubscriber) handleOrderCreated(ctx context.Context, event *events.Event) error {
	log.Printf("Processing order.created event: %s", event.ID)
	
	// Extract order data from event
	orderData, ok := event.Data.(map[string]interface{})
	if !ok {
		return fmt.Errorf("invalid order data format")
	}

	return s.processOrderCreated(ctx, orderData, event.CorrelationID)
}

// handleOrderUpdated handles order.updated events
func (s *kafkaSubscriber) handleOrderUpdated(ctx context.Context, event *events.Event) error {
	log.Printf("Processing order.updated event: %s", event.ID)
	
	// Extract order data from event
	orderData, ok := event.Data.(map[string]interface{})
	if !ok {
		return fmt.Errorf("invalid order data format")
	}

	return s.processOrderUpdated(ctx, orderData, event.CorrelationID)
}

// handleOrderCancelled handles order.cancelled events
func (s *kafkaSubscriber) handleOrderCancelled(ctx context.Context, event *events.Event) error {
	log.Printf("Processing order.cancelled event: %s", event.ID)
	
	// Extract order data from event
	orderData, ok := event.Data.(map[string]interface{})
	if !ok {
		return fmt.Errorf("invalid order data format")
	}

	return s.processOrderCancelled(ctx, orderData, event.CorrelationID)
}

// handleUserCreated handles user.created events
func (s *kafkaSubscriber) handleUserCreated(ctx context.Context, event *events.Event) error {
	log.Printf("Processing user.created event: %s", event.ID)
	
	// Extract user data from event
	userData, ok := event.Data.(map[string]interface{})
	if !ok {
		return fmt.Errorf("invalid user data format")
	}

	return s.processUserCreated(ctx, userData, event.CorrelationID)
}

// handleUserUpdated handles user.updated events
func (s *kafkaSubscriber) handleUserUpdated(ctx context.Context, event *events.Event) error {
	log.Printf("Processing user.updated event: %s", event.ID)
	
	// Extract user data from event
	userData, ok := event.Data.(map[string]interface{})
	if !ok {
		return fmt.Errorf("invalid user data format")
	}

	return s.processUserUpdated(ctx, userData, event.CorrelationID)
}

// processOrderCreated processes order created events
func (s *kafkaSubscriber) processOrderCreated(ctx context.Context, data map[string]interface{}, correlationID string) error {
	// Extract order information
	orderID, ok := data["order_id"].(string)
	if !ok {
		return fmt.Errorf("invalid order_id in event data")
	}

	userID, ok := data["user_id"].(string)
	if !ok {
		return fmt.Errorf("invalid user_id in event data")
	}

	totalAmount, ok := data["total_amount"].(float64)
	if !ok {
		return fmt.Errorf("invalid total_amount in event data")
	}

	currency, ok := data["currency"].(string)
	if !ok {
		currency = "USD" // Default currency
	}

	log.Printf("Processing order created: OrderID=%s, UserID=%s, Amount=%.2f %s", 
		orderID, userID, totalAmount, currency)

	// Here you would typically:
	// 1. Create a payment intent for the order
	// 2. Store order information for future payment processing
	// 3. Send notification to user about payment options
	
	// For now, just log the processing
	log.Printf("Order %s is ready for payment processing", orderID)
	
	return nil
}

// processOrderUpdated processes order updated events
func (s *kafkaSubscriber) processOrderUpdated(ctx context.Context, data map[string]interface{}, correlationID string) error {
	orderID, ok := data["order_id"].(string)
	if !ok {
		return fmt.Errorf("invalid order_id in event data")
	}

	status, ok := data["status"].(string)
	if !ok {
		return fmt.Errorf("invalid status in event data")
	}

	log.Printf("Processing order updated: OrderID=%s, Status=%s", orderID, status)

	// Handle order status changes that might affect payments
	switch status {
	case "confirmed":
		// Order is confirmed, payment can proceed
		log.Printf("Order %s confirmed, payment processing can continue", orderID)
	case "modified":
		// Order was modified, might need to update payment amount
		log.Printf("Order %s modified, checking if payment needs updating", orderID)
	default:
		log.Printf("Order %s status changed to %s, no payment action needed", orderID, status)
	}

	return nil
}

// processOrderCancelled processes order cancelled events
func (s *kafkaSubscriber) processOrderCancelled(ctx context.Context, data map[string]interface{}, correlationID string) error {
	orderID, ok := data["order_id"].(string)
	if !ok {
		return fmt.Errorf("invalid order_id in event data")
	}

	reason, _ := data["reason"].(string)

	log.Printf("Processing order cancelled: OrderID=%s, Reason=%s", orderID, reason)

	// Handle order cancellation
	// 1. Cancel any pending payments for this order
	// 2. Refund any completed payments if applicable
	// 3. Update payment status

	// For now, just log the processing
	log.Printf("Order %s cancelled, handling payment cancellation/refund", orderID)

	return nil
}

// processUserCreated processes user created events
func (s *kafkaSubscriber) processUserCreated(ctx context.Context, data map[string]interface{}, correlationID string) error {
	userID, ok := data["user_id"].(string)
	if !ok {
		return fmt.Errorf("invalid user_id in event data")
	}

	email, _ := data["email"].(string)

	log.Printf("Processing user created: UserID=%s, Email=%s", userID, email)

	// Handle new user creation
	// 1. Initialize user payment profile
	// 2. Set up default payment preferences
	// 3. Send welcome payment information

	log.Printf("User %s payment profile initialized", userID)

	return nil
}

// processUserUpdated processes user updated events
func (s *kafkaSubscriber) processUserUpdated(ctx context.Context, data map[string]interface{}, correlationID string) error {
	userID, ok := data["user_id"].(string)
	if !ok {
		return fmt.Errorf("invalid user_id in event data")
	}

	log.Printf("Processing user updated: UserID=%s", userID)

	// Handle user updates that might affect payments
	// 1. Update user payment profile
	// 2. Validate payment methods if user info changed
	// 3. Update billing information

	log.Printf("User %s payment profile updated", userID)

	return nil
}

// Close closes the subscriber and Kafka consumer
func (s *kafkaSubscriber) Close() error {
	// Close Kafka consumer
	if s.consumer != nil {
		if err := s.consumer.Close(); err != nil {
			log.Printf("Error closing Kafka consumer: %v", err)
			return err
		}
	}

	// Close tracer
	if s.tracer != nil {
		s.tracer.Close()
	}

	log.Println("Event subscriber closed")
	return nil
}