package config

import (
	"os"
	"strconv"
	"strings"
)

type Config struct {
	ServiceName      string
	Port             string
	LogLevel         string
	MongoURI         string
	DatabaseName     string
	JaegerEndpoint   string
	KafkaBrokers     []string
	KafkaTopics      []string
	ConsumerGroup    string
	RedisURL         string
	MetricsPort      string
	Environment      string
}

func Load() *Config {
	return &Config{
		ServiceName:    getEnv("SERVICE_NAME", "analytics-service"),
		Port:           getEnv("PORT", "8006"),
		LogLevel:       getEnv("LOG_LEVEL", "info"),
		MongoURI:       getEnv("MONGO_URI", "mongodb://localhost:27017"),
		DatabaseName:   getEnv("DATABASE_NAME", "analytics_db"),
		JaegerEndpoint: getEnv("JAEGER_ENDPOINT", "http://localhost:14268/api/traces"),
		KafkaBrokers:   getEnvSlice("KAFKA_BROKERS", []string{"localhost:9092"}),
		KafkaTopics: getEnvSlice("KAFKA_TOPICS", []string{
			"user-events",
			"product-events", 
			"order-events",
			"payment-events",
			"notification-events",
		}),
		ConsumerGroup: getEnv("KAFKA_CONSUMER_GROUP", "analytics-service"),
		RedisURL:      getEnv("REDIS_URL", "redis://localhost:6379"),
		MetricsPort:   getEnv("METRICS_PORT", "9006"),
		Environment:   getEnv("ENVIRONMENT", "development"),
	}
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvSlice(key string, defaultValue []string) []string {
	if value := os.Getenv(key); value != "" {
		return strings.Split(value, ",")
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		if boolValue, err := strconv.ParseBool(value); err == nil {
			return boolValue
		}
	}
	return defaultValue
}