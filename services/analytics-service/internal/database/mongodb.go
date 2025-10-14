package database

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"go.mongodb.org/mongo-driver/mongo/readpref"
)

type MongoDB struct {
	Client   *mongo.Client
	Database *mongo.Database
}

func NewMongoDB(uri, dbName string) (*MongoDB, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Set client options
	clientOptions := options.Client().ApplyURI(uri)
	clientOptions.SetMaxPoolSize(100)
	clientOptions.SetMinPoolSize(10)
	clientOptions.SetMaxConnIdleTime(30 * time.Second)

	// Connect to MongoDB
	client, err := mongo.Connect(ctx, clientOptions)
	if err != nil {
		return nil, err
	}

	// Ping the database
	if err := client.Ping(ctx, readpref.Primary()); err != nil {
		return nil, err
	}

	db := client.Database(dbName)

	// Create indexes for analytics collections
	if err := createIndexes(ctx, db); err != nil {
		return nil, err
	}

	return &MongoDB{
		Client:   client,
		Database: db,
	}, nil
}

func (m *MongoDB) Disconnect(ctx context.Context) error {
	return m.Client.Disconnect(ctx)
}

func createIndexes(ctx context.Context, db *mongo.Database) error {
	// Create indexes for analytics collections
	collections := []string{
		"user_analytics",
		"product_analytics", 
		"order_analytics",
		"payment_analytics",
		"event_logs",
		"aggregated_metrics",
	}

	for _, collName := range collections {
		coll := db.Collection(collName)
		
		// Create timestamp index for time-series queries
		timestampIndex := mongo.IndexModel{
			Keys: map[string]int{"timestamp": -1},
		}
		
		// Create compound indexes based on collection type
		var compoundIndex mongo.IndexModel
		switch collName {
		case "user_analytics":
			compoundIndex = mongo.IndexModel{
				Keys: map[string]int{"user_id": 1, "timestamp": -1},
			}
		case "product_analytics":
			compoundIndex = mongo.IndexModel{
				Keys: map[string]int{"product_id": 1, "timestamp": -1},
			}
		case "order_analytics":
			compoundIndex = mongo.IndexModel{
				Keys: map[string]int{"order_id": 1, "timestamp": -1},
			}
		case "payment_analytics":
			compoundIndex = mongo.IndexModel{
				Keys: map[string]int{"payment_id": 1, "timestamp": -1},
			}
		case "event_logs":
			compoundIndex = mongo.IndexModel{
				Keys: map[string]int{"event_type": 1, "timestamp": -1},
			}
		case "aggregated_metrics":
			compoundIndex = mongo.IndexModel{
				Keys: map[string]int{"metric_type": 1, "period": 1, "timestamp": -1},
			}
		}

		indexes := []mongo.IndexModel{timestampIndex, compoundIndex}
		
		if _, err := coll.Indexes().CreateMany(ctx, indexes); err != nil {
			return err
		}
	}

	return nil
}