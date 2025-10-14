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

// ProductRepository handles product data operations
type ProductRepository struct {
	collection *mongo.Collection
}

// NewProductRepository creates a new product repository
func NewProductRepository(db *mongo.Database) *ProductRepository {
	return &ProductRepository{
		collection: db.Collection("products"),
	}
}

// Create creates a new product
func (r *ProductRepository) Create(ctx context.Context, product *models.Product) error {
	product.ID = primitive.NewObjectID()
	product.CreatedAt = time.Now()
	product.UpdatedAt = time.Now()

	_, err := r.collection.InsertOne(ctx, product)
	if err != nil {
		return fmt.Errorf("failed to create product: %w", err)
	}

	return nil
}

// GetByID retrieves a product by ID
func (r *ProductRepository) GetByID(ctx context.Context, id string) (*models.Product, error) {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, fmt.Errorf("invalid product ID: %w", err)
	}

	var product models.Product
	err = r.collection.FindOne(ctx, bson.M{"_id": objectID}).Decode(&product)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get product: %w", err)
	}

	return &product, nil
}

// GetBySKU retrieves a product by SKU
func (r *ProductRepository) GetBySKU(ctx context.Context, sku string) (*models.Product, error) {
	var product models.Product
	err := r.collection.FindOne(ctx, bson.M{"sku": sku}).Decode(&product)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get product by SKU: %w", err)
	}

	return &product, nil
}

// Update updates a product
func (r *ProductRepository) Update(ctx context.Context, id string, product *models.Product) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid product ID: %w", err)
	}

	product.UpdatedAt = time.Now()

	update := bson.M{
		"$set": bson.M{
			"name":        product.Name,
			"description": product.Description,
			"category_id": product.CategoryID,
			"price":       product.Price,
			"currency":    product.Currency,
			"images":      product.Images,
			"attributes":  product.Attributes,
			"tags":        product.Tags,
			"weight":      product.Weight,
			"dimensions":  product.Dimensions,
			"is_active":   product.IsActive,
			"is_digital":  product.IsDigital,
			"updated_at":  product.UpdatedAt,
			"updated_by":  product.UpdatedBy,
		},
	}

	result, err := r.collection.UpdateOne(ctx, bson.M{"_id": objectID}, update)
	if err != nil {
		return fmt.Errorf("failed to update product: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("product not found")
	}

	return nil
}

// Delete deletes a product (soft delete)
func (r *ProductRepository) Delete(ctx context.Context, id string) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid product ID: %w", err)
	}

	update := bson.M{
		"$set": bson.M{
			"is_active":  false,
			"updated_at": time.Now(),
		},
	}

	result, err := r.collection.UpdateOne(ctx, bson.M{"_id": objectID}, update)
	if err != nil {
		return fmt.Errorf("failed to delete product: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("product not found")
	}

	return nil
}

// List retrieves products with filtering, sorting, and pagination
func (r *ProductRepository) List(ctx context.Context, filter *models.ProductFilter, sort *models.ProductSort, limit, offset int) ([]*models.Product, int64, error) {
	// Build filter
	mongoFilter := bson.M{}

	if filter != nil {
		if filter.CategoryID != nil {
			mongoFilter["category_id"] = *filter.CategoryID
		}
		if filter.IsActive != nil {
			mongoFilter["is_active"] = *filter.IsActive
		}
		if filter.IsDigital != nil {
			mongoFilter["is_digital"] = *filter.IsDigital
		}
		if filter.MinPrice != nil {
			if mongoFilter["price"] == nil {
				mongoFilter["price"] = bson.M{}
			}
			mongoFilter["price"].(bson.M)["$gte"] = *filter.MinPrice
		}
		if filter.MaxPrice != nil {
			if mongoFilter["price"] == nil {
				mongoFilter["price"] = bson.M{}
			}
			mongoFilter["price"].(bson.M)["$lte"] = *filter.MaxPrice
		}
		if filter.Currency != "" {
			mongoFilter["currency"] = filter.Currency
		}
		if len(filter.Tags) > 0 {
			mongoFilter["tags"] = bson.M{"$in": filter.Tags}
		}
		if filter.Search != "" {
			mongoFilter["$text"] = bson.M{"$search": filter.Search}
		}
		if filter.CreatedAfter != nil {
			mongoFilter["created_at"] = bson.M{"$gte": *filter.CreatedAfter}
		}
		if filter.CreatedBefore != nil {
			if mongoFilter["created_at"] == nil {
				mongoFilter["created_at"] = bson.M{}
			}
			mongoFilter["created_at"].(bson.M)["$lte"] = *filter.CreatedBefore
		}
	}

	// Build sort
	mongoSort := bson.D{}
	if sort != nil {
		switch sort.Field {
		case "name":
			mongoSort = append(mongoSort, bson.E{Key: "name", Value: getSortDirection(sort.Order)})
		case "price":
			mongoSort = append(mongoSort, bson.E{Key: "price", Value: getSortDirection(sort.Order)})
		case "created_at":
			mongoSort = append(mongoSort, bson.E{Key: "created_at", Value: getSortDirection(sort.Order)})
		case "updated_at":
			mongoSort = append(mongoSort, bson.E{Key: "updated_at", Value: getSortDirection(sort.Order)})
		default:
			mongoSort = append(mongoSort, bson.E{Key: "created_at", Value: -1})
		}
	} else {
		mongoSort = append(mongoSort, bson.E{Key: "created_at", Value: -1})
	}

	// Get total count
	total, err := r.collection.CountDocuments(ctx, mongoFilter)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to count products: %w", err)
	}

	// Find products
	findOptions := options.Find()
	findOptions.SetSort(mongoSort)
	findOptions.SetLimit(int64(limit))
	findOptions.SetSkip(int64(offset))

	cursor, err := r.collection.Find(ctx, mongoFilter, findOptions)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to find products: %w", err)
	}
	defer cursor.Close(ctx)

	var products []*models.Product
	for cursor.Next(ctx) {
		var product models.Product
		if err := cursor.Decode(&product); err != nil {
			return nil, 0, fmt.Errorf("failed to decode product: %w", err)
		}
		products = append(products, &product)
	}

	if err := cursor.Err(); err != nil {
		return nil, 0, fmt.Errorf("cursor error: %w", err)
	}

	return products, total, nil
}

// GetByCategory retrieves products by category ID
func (r *ProductRepository) GetByCategory(ctx context.Context, categoryID string, limit, offset int) ([]*models.Product, error) {
	filter := bson.M{
		"category_id": categoryID,
		"is_active":   true,
	}

	findOptions := options.Find()
	findOptions.SetSort(bson.D{{Key: "created_at", Value: -1}})
	findOptions.SetLimit(int64(limit))
	findOptions.SetSkip(int64(offset))

	cursor, err := r.collection.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, fmt.Errorf("failed to find products by category: %w", err)
	}
	defer cursor.Close(ctx)

	var products []*models.Product
	for cursor.Next(ctx) {
		var product models.Product
		if err := cursor.Decode(&product); err != nil {
			return nil, fmt.Errorf("failed to decode product: %w", err)
		}
		products = append(products, &product)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return products, nil
}

// Search performs text search on products
func (r *ProductRepository) Search(ctx context.Context, query string, limit, offset int) ([]*models.Product, int64, error) {
	filter := bson.M{
		"$text":     bson.M{"$search": query},
		"is_active": true,
	}

	// Get total count
	total, err := r.collection.CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to count search results: %w", err)
	}

	// Find products with text score
	findOptions := options.Find()
	findOptions.SetSort(bson.D{{Key: "score", Value: bson.M{"$meta": "textScore"}}})
	findOptions.SetLimit(int64(limit))
	findOptions.SetSkip(int64(offset))
	findOptions.SetProjection(bson.M{"score": bson.M{"$meta": "textScore"}})

	cursor, err := r.collection.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to search products: %w", err)
	}
	defer cursor.Close(ctx)

	var products []*models.Product
	for cursor.Next(ctx) {
		var product models.Product
		if err := cursor.Decode(&product); err != nil {
			return nil, 0, fmt.Errorf("failed to decode product: %w", err)
		}
		products = append(products, &product)
	}

	if err := cursor.Err(); err != nil {
		return nil, 0, fmt.Errorf("cursor error: %w", err)
	}

	return products, total, nil
}

// UpdateStock updates product stock information
func (r *ProductRepository) UpdateStock(ctx context.Context, id string, quantity int) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid product ID: %w", err)
	}

	update := bson.M{
		"$set": bson.M{
			"stock_quantity": quantity,
			"updated_at":     time.Now(),
		},
	}

	result, err := r.collection.UpdateOne(ctx, bson.M{"_id": objectID}, update)
	if err != nil {
		return fmt.Errorf("failed to update product stock: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("product not found")
	}

	return nil
}

// GetLowStockProducts retrieves products with low stock
func (r *ProductRepository) GetLowStockProducts(ctx context.Context, threshold int) ([]*models.Product, error) {
	filter := bson.M{
		"stock_quantity": bson.M{"$lte": threshold},
		"is_active":      true,
	}

	cursor, err := r.collection.Find(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("failed to find low stock products: %w", err)
	}
	defer cursor.Close(ctx)

	var products []*models.Product
	for cursor.Next(ctx) {
		var product models.Product
		if err := cursor.Decode(&product); err != nil {
			return nil, fmt.Errorf("failed to decode product: %w", err)
		}
		products = append(products, &product)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return products, nil
}

// getSortDirection converts string direction to MongoDB sort value
func getSortDirection(direction string) int {
	if direction == "desc" {
		return -1
	}
	return 1
}