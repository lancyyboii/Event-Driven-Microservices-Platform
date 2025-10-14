package config

import (
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	// Server Configuration
	Port        int    `json:"port"`
	Environment string `json:"environment"`
	GinMode     string `json:"gin_mode"`

	// Database Configuration
	Database DatabaseConfig `json:"database"`

	// JWT Configuration
	JWT JWTConfig `json:"jwt"`

	// NATS Configuration (deprecated, keeping for backward compatibility)
	NATS NATSConfig `json:"nats"`

	// Kafka Configuration
	Kafka KafkaConfig `json:"kafka"`

	// Jaeger Configuration
	Jaeger JaegerConfig `json:"jaeger"`

	// Payment Gateway Configuration
	PaymentGateway PaymentGatewayConfig `json:"payment_gateway"`

	// Redis Configuration
	Redis RedisConfig `json:"redis"`

	// Logging Configuration
	LogLevel  string `json:"log_level"`
	LogFormat string `json:"log_format"`

	// Metrics Configuration
	MetricsEnabled bool   `json:"metrics_enabled"`
	MetricsPath    string `json:"metrics_path"`

	// Health Check Configuration
	HealthCheckInterval time.Duration `json:"health_check_interval"`

	// Rate Limiting Configuration
	RateLimitEnabled           bool `json:"rate_limit_enabled"`
	RateLimitRequestsPerMinute int  `json:"rate_limit_requests_per_minute"`

	// CORS Configuration
	CORS CORSConfig `json:"cors"`

	// GraphQL Configuration
	GraphQL GraphQLConfig `json:"graphql"`

	// Tracing Configuration
	Tracing TracingConfig `json:"tracing"`
}

type DatabaseConfig struct {
	Host            string        `json:"host"`
	Port            int           `json:"port"`
	Name            string        `json:"name"`
	User            string        `json:"user"`
	Password        string        `json:"password"`
	SSLMode         string        `json:"ssl_mode"`
	MaxOpenConns    int           `json:"max_open_conns"`
	MaxIdleConns    int           `json:"max_idle_conns"`
	ConnMaxLifetime time.Duration `json:"conn_max_lifetime"`
}

type JWTConfig struct {
	Secret    string        `json:"secret"`
	ExpiresIn time.Duration `json:"expires_in"`
}

type NATSConfig struct {
	URL       string `json:"url"`
	ClusterID string `json:"cluster_id"`
	ClientID  string `json:"client_id"`
}

type KafkaConfig struct {
	Brokers       []string `json:"brokers"`
	PaymentsTopic string   `json:"payments_topic"`
}

type JaegerConfig struct {
	Endpoint     string  `json:"endpoint"`
	SamplingRate float64 `json:"sampling_rate"`
}

type PaymentGatewayConfig struct {
	URL           string        `json:"url"`
	SecretKey     string        `json:"secret_key"`
	WebhookSecret string        `json:"webhook_secret"`
	Timeout       time.Duration `json:"timeout"`
}

type RedisConfig struct {
	URL      string `json:"url"`
	Password string `json:"password"`
	DB       int    `json:"db"`
	PoolSize int    `json:"pool_size"`
}

type CORSConfig struct {
	AllowedOrigins []string `json:"allowed_origins"`
	AllowedMethods []string `json:"allowed_methods"`
	AllowedHeaders []string `json:"allowed_headers"`
}

type GraphQLConfig struct {
	PlaygroundEnabled    bool `json:"playground_enabled"`
	IntrospectionEnabled bool `json:"introspection_enabled"`
}

type TracingConfig struct {
	JaegerEndpoint   string  `json:"jaeger_endpoint"`
	ServiceName      string  `json:"service_name"`
	SamplerType      string  `json:"sampler_type"`
	SamplerParam     float64 `json:"sampler_param"`
}

func Load() (*Config, error) {
	// Load .env file if it exists
	_ = godotenv.Load()

	config := &Config{
		Port:        getEnvAsInt("PORT", 3004),
		Environment: getEnv("ENVIRONMENT", "development"),
		GinMode:     getEnv("GIN_MODE", "debug"),

		Database: DatabaseConfig{
			Host:            getEnv("DB_HOST", "localhost"),
			Port:            getEnvAsInt("DB_PORT", 5432),
			Name:            getEnv("DB_NAME", "payment_service"),
			User:            getEnv("DB_USER", "postgres"),
			Password:        getEnv("DB_PASSWORD", "postgres"),
			SSLMode:         getEnv("DB_SSL_MODE", "disable"),
			MaxOpenConns:    getEnvAsInt("DB_MAX_OPEN_CONNS", 25),
			MaxIdleConns:    getEnvAsInt("DB_MAX_IDLE_CONNS", 5),
			ConnMaxLifetime: getEnvAsDuration("DB_CONN_MAX_LIFETIME", 300*time.Second),
		},

		JWT: JWTConfig{
			Secret:    getEnv("JWT_SECRET", "your-super-secret-jwt-key"),
			ExpiresIn: getEnvAsDuration("JWT_EXPIRES_IN", 24*time.Hour),
		},

		NATS: NATSConfig{
			URL:       getEnv("NATS_URL", "nats://localhost:4222"),
			ClusterID: getEnv("NATS_CLUSTER_ID", "event-driven-cluster"),
			ClientID:  getEnv("NATS_CLIENT_ID", "payment-service"),
		},

		Kafka: KafkaConfig{
			Brokers:       getEnvAsSlice("KAFKA_BROKERS", []string{"localhost:9092"}),
			PaymentsTopic: getEnv("KAFKA_PAYMENTS_TOPIC", "payments"),
		},

		Jaeger: JaegerConfig{
			Endpoint:     getEnv("JAEGER_ENDPOINT", "http://localhost:14268/api/traces"),
			SamplingRate: getEnvAsFloat("JAEGER_SAMPLING_RATE", 1.0),
		},

		PaymentGateway: PaymentGatewayConfig{
			URL:           getEnv("PAYMENT_GATEWAY_URL", "https://api.stripe.com/v1"),
			SecretKey:     getEnv("PAYMENT_GATEWAY_SECRET_KEY", ""),
			WebhookSecret: getEnv("PAYMENT_GATEWAY_WEBHOOK_SECRET", ""),
			Timeout:       getEnvAsDuration("PAYMENT_TIMEOUT", 30*time.Second),
		},

		Redis: RedisConfig{
			URL:      getEnv("REDIS_URL", "redis://localhost:6379"),
			Password: getEnv("REDIS_PASSWORD", ""),
			DB:       getEnvAsInt("REDIS_DB", 0),
			PoolSize: getEnvAsInt("REDIS_POOL_SIZE", 10),
		},

		LogLevel:  getEnv("LOG_LEVEL", "info"),
		LogFormat: getEnv("LOG_FORMAT", "json"),

		MetricsEnabled: getEnvAsBool("METRICS_ENABLED", true),
		MetricsPath:    getEnv("METRICS_PATH", "/metrics"),

		HealthCheckInterval: getEnvAsDuration("HEALTH_CHECK_INTERVAL", 30*time.Second),

		RateLimitEnabled:           getEnvAsBool("RATE_LIMIT_ENABLED", true),
		RateLimitRequestsPerMinute: getEnvAsInt("RATE_LIMIT_REQUESTS_PER_MINUTE", 100),

		CORS: CORSConfig{
			AllowedOrigins: getEnvAsSlice("CORS_ALLOWED_ORIGINS", []string{"*"}),
			AllowedMethods: getEnvAsSlice("CORS_ALLOWED_METHODS", []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"}),
			AllowedHeaders: getEnvAsSlice("CORS_ALLOWED_HEADERS", []string{"Content-Type", "Authorization", "X-Correlation-ID"}),
		},

		GraphQL: GraphQLConfig{
			PlaygroundEnabled:    getEnvAsBool("GRAPHQL_PLAYGROUND_ENABLED", true),
			IntrospectionEnabled: getEnvAsBool("GRAPHQL_INTROSPECTION_ENABLED", true),
		},

		Tracing: TracingConfig{
			JaegerEndpoint: getEnv("JAEGER_ENDPOINT", "http://localhost:14268/api/traces"),
			ServiceName:    getEnv("JAEGER_SERVICE_NAME", "payment-service"),
			SamplerType:    getEnv("JAEGER_SAMPLER_TYPE", "const"),
			SamplerParam:   getEnvAsFloat("JAEGER_SAMPLER_PARAM", 1.0),
		},
	}

	return config, nil
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvAsInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}

func getEnvAsBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		if boolValue, err := strconv.ParseBool(value); err == nil {
			return boolValue
		}
	}
	return defaultValue
}

func getEnvAsFloat(key string, defaultValue float64) float64 {
	if value := os.Getenv(key); value != "" {
		if floatValue, err := strconv.ParseFloat(value, 64); err == nil {
			return floatValue
		}
	}
	return defaultValue
}

func getEnvAsDuration(key string, defaultValue time.Duration) time.Duration {
	if value := os.Getenv(key); value != "" {
		if duration, err := time.ParseDuration(value); err == nil {
			return duration
		}
	}
	return defaultValue
}

func getEnvAsSlice(key string, defaultValue []string) []string {
	if value := os.Getenv(key); value != "" {
		// Simple split by comma - in production, you might want more sophisticated parsing
		var result []string
		for _, item := range strings.Split(value, ",") {
			if trimmed := strings.TrimSpace(item); trimmed != "" {
				result = append(result, trimmed)
			}
		}
		if len(result) > 0 {
			return result
		}
	}
	return defaultValue
}