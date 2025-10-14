package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds all configuration for the application
type Config struct {
	Server   ServerConfig   `json:"server"`
	Database DatabaseConfig `json:"database"`
	Kafka    KafkaConfig    `json:"kafka"`
	JWT      JWTConfig      `json:"jwt"`
	Tracing  TracingConfig  `json:"tracing"`
	Logging  LoggingConfig  `json:"logging"`
}

// ServerConfig holds server configuration
type ServerConfig struct {
	Port            string        `json:"port"`
	Host            string        `json:"host"`
	Environment     string        `json:"environment"`
	ReadTimeout     time.Duration `json:"read_timeout"`
	WriteTimeout    time.Duration `json:"write_timeout"`
	IdleTimeout     time.Duration `json:"idle_timeout"`
	ShutdownTimeout time.Duration `json:"shutdown_timeout"`
	RateLimit       RateLimitConfig `json:"rate_limit"`
}

// RateLimitConfig holds rate limiting configuration
type RateLimitConfig struct {
	MaxTokens  int           `json:"max_tokens"`
	RefillRate time.Duration `json:"refill_rate"`
}

// DatabaseConfig holds database configuration
type DatabaseConfig struct {
	URI            string        `json:"uri"`
	Database       string        `json:"database"`
	ConnectTimeout time.Duration `json:"connect_timeout"`
	QueryTimeout   time.Duration `json:"query_timeout"`
	MaxPoolSize    uint64        `json:"max_pool_size"`
	MinPoolSize    uint64        `json:"min_pool_size"`
}

// KafkaConfig holds Kafka configuration
type KafkaConfig struct {
	Brokers       []string      `json:"brokers"`
	ClientID      string        `json:"client_id"`
	Topic         string        `json:"topic"`
	RetryMax      int           `json:"retry_max"`
	BatchSize     int           `json:"batch_size"`
	BatchTimeout  time.Duration `json:"batch_timeout"`
	RequiredAcks  int           `json:"required_acks"`
	Compression   string        `json:"compression"`
}

// JWTConfig holds JWT configuration
type JWTConfig struct {
	Secret string `json:"secret"`
}

// TracingConfig holds tracing configuration
type TracingConfig struct {
	ServiceName string  `json:"service_name"`
	JaegerURL   string  `json:"jaeger_url"`
	SampleRate  float64 `json:"sample_rate"`
}

// LoggingConfig holds logging configuration
type LoggingConfig struct {
	Level  string `json:"level"`
	Format string `json:"format"`
}

// LoadConfig loads configuration from environment variables
func LoadConfig() (*Config, error) {
	config := &Config{
		Server: ServerConfig{
			Port:            getEnv("PORT", "8080"),
			Host:            getEnv("HOST", "0.0.0.0"),
			Environment:     getEnv("ENVIRONMENT", "development"),
			ReadTimeout:     getDurationEnv("READ_TIMEOUT", 30*time.Second),
			WriteTimeout:    getDurationEnv("WRITE_TIMEOUT", 30*time.Second),
			IdleTimeout:     getDurationEnv("IDLE_TIMEOUT", 120*time.Second),
			ShutdownTimeout: getDurationEnv("SHUTDOWN_TIMEOUT", 30*time.Second),
			RateLimit: RateLimitConfig{
				MaxTokens:  getEnvAsInt("RATE_LIMIT_MAX_TOKENS", 100),
				RefillRate: getDurationEnv("RATE_LIMIT_REFILL_RATE", time.Minute),
			},
		},
		Database: DatabaseConfig{
			URI:            getEnv("MONGODB_URI", "mongodb://localhost:27017"),
			Database:       getEnv("MONGODB_DATABASE", "product_service"),
			ConnectTimeout: getDurationEnv("MONGODB_CONNECT_TIMEOUT", 10*time.Second),
			QueryTimeout:   getDurationEnv("MONGODB_QUERY_TIMEOUT", 30*time.Second),
			MaxPoolSize:    getEnvAsUint64("MONGODB_MAX_POOL_SIZE", 100),
			MinPoolSize:    getEnvAsUint64("MONGODB_MIN_POOL_SIZE", 5),
		},
		Kafka: KafkaConfig{
			Brokers:       getSliceEnv("KAFKA_BROKERS", []string{"localhost:9092"}),
			ClientID:      getEnv("KAFKA_CLIENT_ID", "product-service"),
			Topic:         getEnv("KAFKA_TOPIC", "product-events"),
			RetryMax:      getEnvAsInt("KAFKA_RETRY_MAX", 3),
			BatchSize:     getEnvAsInt("KAFKA_BATCH_SIZE", 100),
			BatchTimeout:  getDurationEnv("KAFKA_BATCH_TIMEOUT", 10*time.Millisecond),
			RequiredAcks:  getEnvAsInt("KAFKA_REQUIRED_ACKS", 1),
			Compression:   getEnv("KAFKA_COMPRESSION", "snappy"),
		},
		JWT: JWTConfig{
			Secret: getEnv("JWT_SECRET", "your-secret-key"),
		},
		Tracing: TracingConfig{
			ServiceName: getEnv("TRACING_SERVICE_NAME", "product-service"),
			JaegerURL:   getEnv("JAEGER_URL", "http://localhost:14268/api/traces"),
			SampleRate:  getEnvAsFloat64("TRACING_SAMPLE_RATE", 1.0),
		},
		Logging: LoggingConfig{
			Level:  getEnv("LOG_LEVEL", "info"),
			Format: getEnv("LOG_FORMAT", "json"),
		},
	}

	// Validate required configuration
	if err := config.Validate(); err != nil {
		return nil, fmt.Errorf("invalid configuration: %w", err)
	}

	return config, nil
}

// Validate validates the configuration
func (c *Config) Validate() error {
	if c.Database.URI == "" {
		return fmt.Errorf("database URI is required")
	}

	if c.Database.Database == "" {
		return fmt.Errorf("database name is required")
	}

	if len(c.Kafka.Brokers) == 0 {
		return fmt.Errorf("at least one Kafka broker is required")
	}

	if c.JWT.Secret == "" || c.JWT.Secret == "your-secret-key" {
		return fmt.Errorf("JWT secret must be set and not use default value")
	}

	if c.Tracing.SampleRate < 0 || c.Tracing.SampleRate > 1 {
		return fmt.Errorf("tracing sample rate must be between 0 and 1")
	}

	return nil
}

// getEnv gets an environment variable with a fallback value
func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

// getEnvAsInt gets an environment variable as integer with a fallback value
func getEnvAsInt(key string, fallback int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return fallback
}

// getEnvAsBool gets an environment variable as boolean with a fallback value
func getEnvAsBool(key string, fallback bool) bool {
	if value := os.Getenv(key); value != "" {
		if boolValue, err := strconv.ParseBool(value); err == nil {
			return boolValue
		}
	}
	return fallback
}

// getEnvAsUint64 gets an environment variable as uint64 with a fallback value
func getEnvAsUint64(key string, fallback uint64) uint64 {
	if value := os.Getenv(key); value != "" {
		if uint64Value, err := strconv.ParseUint(value, 10, 64); err == nil {
			return uint64Value
		}
	}
	return fallback
}

// getEnvAsFloat64 gets an environment variable as float64 with a fallback value
func getEnvAsFloat64(key string, fallback float64) float64 {
	if value := os.Getenv(key); value != "" {
		if float64Value, err := strconv.ParseFloat(value, 64); err == nil {
			return float64Value
		}
	}
	return fallback
}

// getDurationEnv gets an environment variable as time.Duration with a fallback value
func getDurationEnv(key string, fallback time.Duration) time.Duration {
	if value := os.Getenv(key); value != "" {
		if duration, err := time.ParseDuration(value); err == nil {
			return duration
		}
	}
	return fallback
}

// getSliceEnv gets an environment variable as string slice with a fallback value
func getSliceEnv(key string, fallback []string) []string {
	if value := os.Getenv(key); value != "" {
		return strings.Split(value, ",")
	}
	return fallback
}