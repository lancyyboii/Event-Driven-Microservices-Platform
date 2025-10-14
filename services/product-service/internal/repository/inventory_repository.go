package repository

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"product-service/internal/models"
)

// InventoryRepository handles inventory data operations
type InventoryRepository struct {
	collection *mongo.Collection
}

// NewInventoryRepository creates a new inventory repository
func NewInventoryRepository(db *mongo.Database) *InventoryRepository {
	return &InventoryRepository{
		collection: db.Collection("inventory"),
	}
}

// Create creates a new inventory record
func (r *InventoryRepository) Create(ctx context.Context, inventory *models.Inventory) error {
	inventory.ID = primitive.NewObjectID()
	inventory.CreatedAt = time.Now()
	inventory.UpdatedAt = time.Now()

	_, err := r.collection.InsertOne(ctx, inventory)
	if err != nil {
		return fmt.Errorf("failed to create inventory: %w", err)
	}

	return nil
}

// GetByID retrieves an inventory record by ID
func (r *InventoryRepository) GetByID(ctx context.Context, id string) (*models.Inventory, error) {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, fmt.Errorf("invalid inventory ID: %w", err)
	}

	var inventory models.Inventory
	err = r.collection.FindOne(ctx, bson.M{"_id": objectID}).Decode(&inventory)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get inventory: %w", err)
	}

	return &inventory, nil
}

// GetByProductID retrieves inventory by product ID
func (r *InventoryRepository) GetByProductID(ctx context.Context, productID string) (*models.Inventory, error) {
	var inventory models.Inventory
	err := r.collection.FindOne(ctx, bson.M{"product_id": productID}).Decode(&inventory)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get inventory by product ID: %w", err)
	}

	return &inventory, nil
}

// Update updates an inventory record
func (r *InventoryRepository) Update(ctx context.Context, id string, inventory *models.Inventory) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid inventory ID: %w", err)
	}

	inventory.UpdatedAt = time.Now()

	update := bson.M{
		"$set": bson.M{
			"quantity":          inventory.Quantity,
			"reserved_quantity": inventory.ReservedQuantity,
			"min_stock_level":   inventory.MinStockLevel,
			"max_stock_level":   inventory.MaxStockLevel,
			"reorder_point":     inventory.ReorderPoint,
			"reorder_quantity":  inventory.ReorderQuantity,
			"location":          inventory.Location,
			"warehouse":         inventory.Warehouse,
			"supplier":          inventory.Supplier,
			"cost":              inventory.Cost,
			"last_restocked":    inventory.LastRestocked,
			"updated_at":        inventory.UpdatedAt,
		},
	}

	result, err := r.collection.UpdateOne(ctx, bson.M{"_id": objectID}, update)
	if err != nil {
		return fmt.Errorf("failed to update inventory: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("inventory not found")
	}

	return nil
}

// Delete deletes an inventory record
func (r *InventoryRepository) Delete(ctx context.Context, id string) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid inventory ID: %w", err)
	}

	result, err := r.collection.DeleteOne(ctx, bson.M{"_id": objectID})
	if err != nil {
		return fmt.Errorf("failed to delete inventory: %w", err)
	}

	if result.DeletedCount == 0 {
		return fmt.Errorf("inventory not found")
	}

	return nil
}

// List retrieves inventory records with filtering, sorting, and pagination
func (r *InventoryRepository) List(ctx context.Context, filter *models.InventoryFilter, sort *models.InventorySort, limit, offset int) ([]*models.Inventory, int64, error) {
	// Build filter
	mongoFilter := bson.M{}

	if filter != nil {
		if filter.ProductID != nil {
			mongoFilter["product_id"] = *filter.ProductID
		}
		if filter.Warehouse != "" {
			mongoFilter["warehouse"] = filter.Warehouse
		}
		if filter.Location != "" {
			mongoFilter["location"] = filter.Location
		}
		if filter.Supplier != "" {
			mongoFilter["supplier"] = filter.Supplier
		}
		if filter.MinQuantity != nil {
			mongoFilter["quantity"] = bson.M{"$gte": *filter.MinQuantity}
		}
		if filter.MaxQuantity != nil {
			if mongoFilter["quantity"] == nil {
				mongoFilter["quantity"] = bson.M{}
			}
			mongoFilter["quantity"].(bson.M)["$lte"] = *filter.MaxQuantity
		}
		if filter.LowStock {
			mongoFilter["$expr"] = bson.M{
				"$lte": []interface{}{"$quantity", "$reorder_point"},
			}
		}
		if filter.OutOfStock {
			mongoFilter["quantity"] = 0
		}
	}

	// Build sort
	mongoSort := bson.D{}
	if sort != nil {
		switch sort.Field {
		case "quantity":
			mongoSort = append(mongoSort, bson.E{Key: "quantity", Value: getSortDirection(sort.Order)})
		case "reserved_quantity":
			mongoSort = append(mongoSort, bson.E{Key: "reserved_quantity", Value: getSortDirection(sort.Order)})
		case "updated_at":
			mongoSort = append(mongoSort, bson.E{Key: "updated_at", Value: getSortDirection(sort.Order)})
		default:
			mongoSort = append(mongoSort, bson.E{Key: "updated_at", Value: -1})
		}
	} else {
		mongoSort = append(mongoSort, bson.E{Key: "updated_at", Value: -1})
	}

	// Get total count
	total, err := r.collection.CountDocuments(ctx, mongoFilter)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to count inventory: %w", err)
	}

	// Find inventory records
	findOptions := options.Find()
	findOptions.SetSort(mongoSort)
	findOptions.SetLimit(int64(limit))
	findOptions.SetSkip(int64(offset))

	cursor, err := r.collection.Find(ctx, mongoFilter, findOptions)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to find inventory: %w", err)
	}
	defer cursor.Close(ctx)

	var inventories []*models.Inventory
	for cursor.Next(ctx) {
		var inventory models.Inventory
		if err := cursor.Decode(&inventory); err != nil {
			return nil, 0, fmt.Errorf("failed to decode inventory: %w", err)
		}
		inventories = append(inventories, &inventory)
	}

	if err := cursor.Err(); err != nil {
		return nil, 0, fmt.Errorf("cursor error: %w", err)
	}

	return inventories, total, nil
}

// AdjustQuantity adjusts inventory quantity
func (r *InventoryRepository) AdjustQuantity(ctx context.Context, productID string, adjustment int, movementType models.InventoryMovementType) error {
	filter := bson.M{"product_id": productID}
	
	update := bson.M{
		"$inc": bson.M{"quantity": adjustment},
		"$set": bson.M{"updated_at": time.Now()},
	}

	result, err := r.collection.UpdateOne(ctx, filter, update)
	if err != nil {
		return fmt.Errorf("failed to adjust inventory quantity: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("inventory not found for product ID: %s", productID)
	}

	return nil
}

// ReserveQuantity reserves inventory quantity
func (r *InventoryRepository) ReserveQuantity(ctx context.Context, productID string, quantity int) error {
	filter := bson.M{
		"product_id": productID,
		"$expr": bson.M{
			"$gte": []interface{}{
				bson.M{"$subtract": []interface{}{"$quantity", "$reserved_quantity"}},
				quantity,
			},
		},
	}

	update := bson.M{
		"$inc": bson.M{"reserved_quantity": quantity},
		"$set": bson.M{"updated_at": time.Now()},
	}

	result, err := r.collection.UpdateOne(ctx, filter, update)
	if err != nil {
		return fmt.Errorf("failed to reserve inventory quantity: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("insufficient inventory for product ID: %s", productID)
	}

	return nil
}

// ReleaseQuantity releases reserved inventory quantity
func (r *InventoryRepository) ReleaseQuantity(ctx context.Context, productID string, quantity int) error {
	filter := bson.M{
		"product_id": productID,
		"reserved_quantity": bson.M{"$gte": quantity},
	}

	update := bson.M{
		"$inc": bson.M{"reserved_quantity": -quantity},
		"$set": bson.M{"updated_at": time.Now()},
	}

	result, err := r.collection.UpdateOne(ctx, filter, update)
	if err != nil {
		return fmt.Errorf("failed to release inventory quantity: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("insufficient reserved quantity for product ID: %s", productID)
	}

	return nil
}

// CommitReservation commits a reservation by reducing both quantity and reserved quantity
func (r *InventoryRepository) CommitReservation(ctx context.Context, productID string, quantity int) error {
	filter := bson.M{
		"product_id": productID,
		"reserved_quantity": bson.M{"$gte": quantity},
	}

	update := bson.M{
		"$inc": bson.M{
			"quantity":          -quantity,
			"reserved_quantity": -quantity,
		},
		"$set": bson.M{"updated_at": time.Now()},
	}

	result, err := r.collection.UpdateOne(ctx, filter, update)
	if err != nil {
		return fmt.Errorf("failed to commit reservation: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("insufficient reserved quantity for product ID: %s", productID)
	}

	return nil
}

// GetLowStockItems retrieves inventory items with low stock
func (r *InventoryRepository) GetLowStockItems(ctx context.Context) ([]*models.Inventory, error) {
	filter := bson.M{
		"$expr": bson.M{
			"$lte": []interface{}{"$quantity", "$reorder_point"},
		},
	}

	cursor, err := r.collection.Find(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("failed to find low stock items: %w", err)
	}
	defer cursor.Close(ctx)

	var inventories []*models.Inventory
	for cursor.Next(ctx) {
		var inventory models.Inventory
		if err := cursor.Decode(&inventory); err != nil {
			return nil, fmt.Errorf("failed to decode inventory: %w", err)
		}
		inventories = append(inventories, &inventory)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return inventories, nil
}

// GetOutOfStockItems retrieves inventory items that are out of stock
func (r *InventoryRepository) GetOutOfStockItems(ctx context.Context) ([]*models.Inventory, error) {
	filter := bson.M{"quantity": 0}

	cursor, err := r.collection.Find(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("failed to find out of stock items: %w", err)
	}
	defer cursor.Close(ctx)

	var inventories []*models.Inventory
	for cursor.Next(ctx) {
		var inventory models.Inventory
		if err := cursor.Decode(&inventory); err != nil {
			return nil, fmt.Errorf("failed to decode inventory: %w", err)
		}
		inventories = append(inventories, &inventory)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return inventories, nil
}

// GetInventoryStats retrieves inventory statistics
func (r *InventoryRepository) GetInventoryStats(ctx context.Context) (*models.InventoryStats, error) {
	pipeline := []bson.M{
		{
			"$group": bson.M{
				"_id": nil,
				"total_items": bson.M{"$sum": 1},
				"total_quantity": bson.M{"$sum": "$quantity"},
				"total_reserved": bson.M{"$sum": "$reserved_quantity"},
				"total_value": bson.M{"$sum": bson.M{
					"$multiply": []interface{}{"$quantity", "$cost"},
				}},
				"low_stock_count": bson.M{
					"$sum": bson.M{
						"$cond": []interface{}{
							bson.M{"$lte": []interface{}{"$quantity", "$reorder_point"}},
							1,
							0,
						},
					},
				},
				"out_of_stock_count": bson.M{
					"$sum": bson.M{
						"$cond": []interface{}{
							bson.M{"$eq": []interface{}{"$quantity", 0}},
							1,
							0,
						},
					},
				},
			},
		},
	}

	cursor, err := r.collection.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, fmt.Errorf("failed to get inventory stats: %w", err)
	}
	defer cursor.Close(ctx)

	var stats models.InventoryStats
	if cursor.Next(ctx) {
		var result bson.M
		if err := cursor.Decode(&result); err != nil {
			return nil, fmt.Errorf("failed to decode inventory stats: %w", err)
		}

		stats.TotalProducts = int64(result["total_items"].(int32))
		stats.TotalQuantity = int(result["total_quantity"].(int32))
		stats.TotalReserved = int(result["total_reserved"].(int32))
		stats.TotalValue = result["total_value"].(float64)
		stats.LowStockCount = int64(result["low_stock_count"].(int32))
		stats.OutOfStockCount = int64(result["out_of_stock_count"].(int32))
	}

	return &stats, nil
}

// GetInventoryByWarehouse retrieves inventory grouped by warehouse
func (r *InventoryRepository) GetInventoryByWarehouse(ctx context.Context, warehouse string) ([]*models.Inventory, error) {
	filter := bson.M{"warehouse": warehouse}

	cursor, err := r.collection.Find(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("failed to find inventory by warehouse: %w", err)
	}
	defer cursor.Close(ctx)

	var inventories []*models.Inventory
	for cursor.Next(ctx) {
		var inventory models.Inventory
		if err := cursor.Decode(&inventory); err != nil {
			return nil, fmt.Errorf("failed to decode inventory: %w", err)
		}
		inventories = append(inventories, &inventory)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return inventories, nil
}

// UpdateLastRestocked updates the last restocked timestamp
func (r *InventoryRepository) UpdateLastRestocked(ctx context.Context, productID string) error {
	filter := bson.M{"product_id": productID}
	
	update := bson.M{
		"$set": bson.M{
			"last_restocked": time.Now(),
			"updated_at":     time.Now(),
		},
	}

	result, err := r.collection.UpdateOne(ctx, filter, update)
	if err != nil {
		return fmt.Errorf("failed to update last restocked: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("inventory not found for product ID: %s", productID)
	}

	return nil
}