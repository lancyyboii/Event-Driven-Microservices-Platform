package database

import (
	"fmt"
	"log"
	"time"

	"github.com/payment-service/internal/config"
	"github.com/payment-service/internal/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// DB holds the database connection
var DB *gorm.DB

// Connect establishes a connection to the PostgreSQL database
func Connect(cfg *config.Config) error {
	var err error
	
	// Build DSN (Data Source Name)
	dsn := fmt.Sprintf(
		"host=%s port=%d user=%s password=%s dbname=%s sslmode=%s TimeZone=UTC",
		cfg.Database.Host,
		cfg.Database.Port,
		cfg.Database.User,
		cfg.Database.Password,
		cfg.Database.Name,
		cfg.Database.SSLMode,
	)

	// Configure GORM logger based on environment
	var gormLogger logger.Interface
	if cfg.Server.Environment == "development" {
		gormLogger = logger.Default.LogMode(logger.Info)
	} else {
		gormLogger = logger.Default.LogMode(logger.Silent)
	}

	// Open database connection
	DB, err = gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: gormLogger,
		NowFunc: func() time.Time {
			return time.Now().UTC()
		},
	})
	if err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}

	// Get underlying sql.DB to configure connection pool
	sqlDB, err := DB.DB()
	if err != nil {
		return fmt.Errorf("failed to get underlying sql.DB: %w", err)
	}

	// Configure connection pool
	sqlDB.SetMaxIdleConns(cfg.Database.MaxIdleConns)
	sqlDB.SetMaxOpenConns(cfg.Database.MaxOpenConns)
	sqlDB.SetConnMaxLifetime(cfg.Database.ConnMaxLifetime)

	// Test the connection
	if err := sqlDB.Ping(); err != nil {
		return fmt.Errorf("failed to ping database: %w", err)
	}

	log.Println("Successfully connected to PostgreSQL database")
	return nil
}

// Migrate runs database migrations
func Migrate() error {
	if DB == nil {
		return fmt.Errorf("database connection is not initialized")
	}

	log.Println("Running database migrations...")

	// Enable UUID extension
	if err := DB.Exec("CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\"").Error; err != nil {
		return fmt.Errorf("failed to create uuid-ossp extension: %w", err)
	}

	// Auto-migrate models
	err := DB.AutoMigrate(
		&models.Payment{},
		&models.Transaction{},
		&models.Refund{},
		&models.PaymentCard{},
		&models.PaymentWebhook{},
	)
	if err != nil {
		return fmt.Errorf("failed to run migrations: %w", err)
	}

	// Create indexes for better performance
	if err := createIndexes(); err != nil {
		return fmt.Errorf("failed to create indexes: %w", err)
	}

	log.Println("Database migrations completed successfully")
	return nil
}

// createIndexes creates additional database indexes for performance
func createIndexes() error {
	indexes := []string{
		// Payment indexes
		"CREATE INDEX IF NOT EXISTS idx_payments_status_created_at ON payments(status, created_at)",
		"CREATE INDEX IF NOT EXISTS idx_payments_user_id_status ON payments(user_id, status)",
		"CREATE INDEX IF NOT EXISTS idx_payments_order_id_status ON payments(order_id, status)",
		"CREATE INDEX IF NOT EXISTS idx_payments_created_at_desc ON payments(created_at DESC)",
		"CREATE INDEX IF NOT EXISTS idx_payments_amount_currency ON payments(amount, currency)",

		// Transaction indexes
		"CREATE INDEX IF NOT EXISTS idx_transactions_payment_id_type ON transactions(payment_id, type)",
		"CREATE INDEX IF NOT EXISTS idx_transactions_status_created_at ON transactions(status, created_at)",
		"CREATE INDEX IF NOT EXISTS idx_transactions_external_txn_id ON transactions(external_txn_id) WHERE external_txn_id IS NOT NULL",

		// Refund indexes
		"CREATE INDEX IF NOT EXISTS idx_refunds_payment_id_status ON refunds(payment_id, status)",
		"CREATE INDEX IF NOT EXISTS idx_refunds_status_created_at ON refunds(status, created_at)",

		// Payment card indexes
		"CREATE INDEX IF NOT EXISTS idx_payment_cards_user_id_deleted_at ON payment_cards(user_id, deleted_at)",
		"CREATE INDEX IF NOT EXISTS idx_payment_cards_fingerprint ON payment_cards(fingerprint) WHERE fingerprint IS NOT NULL",

		// Webhook indexes
		"CREATE INDEX IF NOT EXISTS idx_payment_webhooks_event_type_processed ON payment_webhooks(event_type, processed)",
		"CREATE INDEX IF NOT EXISTS idx_payment_webhooks_processed_created_at ON payment_webhooks(processed, created_at)",
		"CREATE INDEX IF NOT EXISTS idx_payment_webhooks_payment_id ON payment_webhooks(payment_id) WHERE payment_id IS NOT NULL",
	}

	for _, index := range indexes {
		if err := DB.Exec(index).Error; err != nil {
			log.Printf("Warning: Failed to create index: %s, error: %v", index, err)
			// Continue with other indexes even if one fails
		}
	}

	return nil
}

// Close closes the database connection
func Close() error {
	if DB == nil {
		return nil
	}

	sqlDB, err := DB.DB()
	if err != nil {
		return fmt.Errorf("failed to get underlying sql.DB: %w", err)
	}

	if err := sqlDB.Close(); err != nil {
		return fmt.Errorf("failed to close database connection: %w", err)
	}

	log.Println("Database connection closed")
	return nil
}

// GetDB returns the database instance
func GetDB() *gorm.DB {
	return DB
}

// HealthCheck performs a database health check
func HealthCheck() error {
	if DB == nil {
		return fmt.Errorf("database connection is not initialized")
	}

	sqlDB, err := DB.DB()
	if err != nil {
		return fmt.Errorf("failed to get underlying sql.DB: %w", err)
	}

	if err := sqlDB.Ping(); err != nil {
		return fmt.Errorf("database ping failed: %w", err)
	}

	return nil
}

// GetConnectionStats returns database connection statistics
func GetConnectionStats() map[string]interface{} {
	if DB == nil {
		return map[string]interface{}{
			"status": "disconnected",
		}
	}

	sqlDB, err := DB.DB()
	if err != nil {
		return map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
		}
	}

	stats := sqlDB.Stats()
	return map[string]interface{}{
		"status":           "connected",
		"open_connections": stats.OpenConnections,
		"in_use":          stats.InUse,
		"idle":            stats.Idle,
		"wait_count":      stats.WaitCount,
		"wait_duration":   stats.WaitDuration.String(),
		"max_idle_closed": stats.MaxIdleClosed,
		"max_lifetime_closed": stats.MaxLifetimeClosed,
	}
}