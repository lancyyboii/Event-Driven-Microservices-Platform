package database

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"go.mongodb.org/mongo-driver/mongo/readpref"
)

// MongoDB represents a MongoDB database connection
type MongoDB struct {
	Client   *mongo.Client
	Database *mongo.Database
}

// NewMongoDB creates a new MongoDB connection
func NewMongoDB(uri, databaseName string) (*MongoDB, error) {
	// Set client options
	clientOptions := options.Client().ApplyURI(uri)
	
	// Set connection timeout
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Connect to MongoDB
	client, err := mongo.Connect(ctx, clientOptions)
	if err != nil {
		return nil, err
	}

	// Ping the database to verify connection
	if err := client.Ping(ctx, readpref.Primary()); err != nil {
		return nil, err
	}

	database := client.Database(databaseName)

	return &MongoDB{
		Client:   client,
		Database: database,
	}, nil
}

// Disconnect closes the MongoDB connection
func (m *MongoDB) Disconnect() error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	
	return m.Client.Disconnect(ctx)
}

// Ping checks if the database connection is alive
func (m *MongoDB) Ping() error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	
	return m.Client.Ping(ctx, readpref.Primary())
}

// Collection returns a collection from the database
func (m *MongoDB) Collection(name string) *mongo.Collection {
	return m.Database.Collection(name)
}

// CreateIndexes creates indexes for the collections
func (m *MongoDB) CreateIndexes() error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Product collection indexes
	productCollection := m.Collection("products")
	productIndexes := []mongo.IndexModel{
		{
			Keys: map[string]interface{}{
				"sku": 1,
			},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: map[string]interface{}{
				"name": "text",
				"description": "text",
			},
		},
		{
			Keys: map[string]interface{}{
				"category_id": 1,
			},
		},
		{
			Keys: map[string]interface{}{
				"is_active": 1,
			},
		},
		{
			Keys: map[string]interface{}{
				"created_at": 1,
			},
		},
	}

	if _, err := productCollection.Indexes().CreateMany(ctx, productIndexes); err != nil {
		return err
	}

	// Category collection indexes
	categoryCollection := m.Collection("categories")
	categoryIndexes := []mongo.IndexModel{
		{
			Keys: map[string]interface{}{
				"slug": 1,
			},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: map[string]interface{}{
				"name": "text",
				"description": "text",
			},
		},
		{
			Keys: map[string]interface{}{
				"parent_id": 1,
			},
		},
		{
			Keys: map[string]interface{}{
				"is_active": 1,
			},
		},
	}

	if _, err := categoryCollection.Indexes().CreateMany(ctx, categoryIndexes); err != nil {
		return err
	}

	// Inventory collection indexes
	inventoryCollection := m.Collection("inventory")
	inventoryIndexes := []mongo.IndexModel{
		{
			Keys: map[string]interface{}{
				"product_id": 1,
			},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: map[string]interface{}{
				"quantity": 1,
			},
		},
		{
			Keys: map[string]interface{}{
				"reserved_quantity": 1,
			},
		},
		{
			Keys: map[string]interface{}{
				"updated_at": 1,
			},
		},
	}

	if _, err := inventoryCollection.Indexes().CreateMany(ctx, inventoryIndexes); err != nil {
		return err
	}

	return nil
}