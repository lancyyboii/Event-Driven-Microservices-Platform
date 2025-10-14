#!/bin/bash

# Wait for Kafka to be ready
echo "Waiting for Kafka to be ready..."
until kafka-broker-api-versions --bootstrap-server kafka:29092 > /dev/null 2>&1; do
  echo "Kafka is not ready yet. Waiting..."
  sleep 5
done

echo "Kafka is ready. Creating topics..."

# Create topics with proper partitioning and retention
# Partitioning by entity ID for better distribution

# Users events topic
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic users.events \
  --partitions 3 \
  --replication-factor 1 \
  --config retention.ms=604800000 \
  --config cleanup.policy=delete \
  --if-not-exists

# Products events topic
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic products.events \
  --partitions 3 \
  --replication-factor 1 \
  --config retention.ms=604800000 \
  --config cleanup.policy=delete \
  --if-not-exists

# Orders events topic
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic orders.events \
  --partitions 5 \
  --replication-factor 1 \
  --config retention.ms=604800000 \
  --config cleanup.policy=delete \
  --if-not-exists

# Payments events topic
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic payments.events \
  --partitions 3 \
  --replication-factor 1 \
  --config retention.ms=604800000 \
  --config cleanup.policy=delete \
  --if-not-exists

# Notifications events topic
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic notifications.events \
  --partitions 3 \
  --replication-factor 1 \
  --config retention.ms=604800000 \
  --config cleanup.policy=delete \
  --if-not-exists

# Analytics events topic (for aggregated data)
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic analytics.events \
  --partitions 3 \
  --replication-factor 1 \
  --config retention.ms=2592000000 \
  --config cleanup.policy=delete \
  --if-not-exists

# Dead letter queue topic
kafka-topics --create \
  --bootstrap-server kafka:29092 \
  --topic dlq.events \
  --partitions 1 \
  --replication-factor 1 \
  --config retention.ms=2592000000 \
  --config cleanup.policy=delete \
  --if-not-exists

echo "Topics created successfully!"

# List all topics to verify
echo "Current topics:"
kafka-topics --list --bootstrap-server kafka:29092

echo "Topic initialization completed!"