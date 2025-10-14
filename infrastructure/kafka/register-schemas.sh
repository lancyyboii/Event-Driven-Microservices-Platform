#!/bin/bash

# Schema Registry URL
SCHEMA_REGISTRY_URL="http://localhost:8081"

# Wait for Schema Registry to be ready
echo "Waiting for Schema Registry to be ready..."
until curl -f $SCHEMA_REGISTRY_URL/subjects > /dev/null 2>&1; do
    echo "Schema Registry is unavailable - sleeping"
    sleep 5
done

echo "Schema Registry is ready!"

# Function to register a schema
register_schema() {
    local subject=$1
    local schema_file=$2
    
    echo "Registering schema for subject: $subject"
    
    # Read the schema file and escape quotes
    schema_content=$(cat $schema_file | jq -c .)
    
    # Create the JSON payload
    payload=$(jq -n --arg schema "$schema_content" '{schema: $schema, schemaType: "AVRO"}')
    
    # Register the schema
    response=$(curl -s -X POST \
        -H "Content-Type: application/vnd.schemaregistry.v1+json" \
        --data "$payload" \
        "$SCHEMA_REGISTRY_URL/subjects/$subject/versions")
    
    if echo "$response" | jq -e '.id' > /dev/null; then
        echo "✓ Successfully registered schema for $subject with ID: $(echo $response | jq -r '.id')"
    else
        echo "✗ Failed to register schema for $subject"
        echo "Response: $response"
    fi
}

# Register all schemas
echo "Starting schema registration..."

# User events
register_schema "users.events-value" "/kafka/schemas/user-events.avsc"

# Order events  
register_schema "orders.events-value" "/kafka/schemas/order-events.avsc"

# Payment events
register_schema "payments.events-value" "/kafka/schemas/payment-events.avsc"

# Product events
register_schema "products.events-value" "/kafka/schemas/product-events.avsc"

# Notification events
register_schema "notifications.events-value" "/kafka/schemas/notification-events.avsc"

# Analytics events
register_schema "analytics.events-value" "/kafka/schemas/analytics-events.avsc"

echo "Schema registration completed!"

# List all registered subjects
echo "Registered subjects:"
curl -s "$SCHEMA_REGISTRY_URL/subjects" | jq -r '.[]' | sort

echo "Schema Registry setup complete!"