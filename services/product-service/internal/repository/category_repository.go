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

// CategoryRepository handles category data operations
type CategoryRepository struct {
	collection *mongo.Collection
}

// NewCategoryRepository creates a new category repository
func NewCategoryRepository(db *mongo.Database) *CategoryRepository {
	return &CategoryRepository{
		collection: db.Collection("categories"),
	}
}

// Create creates a new category
func (r *CategoryRepository) Create(ctx context.Context, category *models.Category) error {
	category.ID = primitive.NewObjectID()
	category.CreatedAt = time.Now()
	category.UpdatedAt = time.Now()

	_, err := r.collection.InsertOne(ctx, category)
	if err != nil {
		return fmt.Errorf("failed to create category: %w", err)
	}

	return nil
}

// GetByID retrieves a category by ID
func (r *CategoryRepository) GetByID(ctx context.Context, id string) (*models.Category, error) {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, fmt.Errorf("invalid category ID: %w", err)
	}

	var category models.Category
	err = r.collection.FindOne(ctx, bson.M{"_id": objectID}).Decode(&category)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get category: %w", err)
	}

	return &category, nil
}

// GetBySlug retrieves a category by slug
func (r *CategoryRepository) GetBySlug(ctx context.Context, slug string) (*models.Category, error) {
	var category models.Category
	err := r.collection.FindOne(ctx, bson.M{"slug": slug}).Decode(&category)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get category by slug: %w", err)
	}

	return &category, nil
}

// Update updates a category
func (r *CategoryRepository) Update(ctx context.Context, id string, category *models.Category) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid category ID: %w", err)
	}

	category.UpdatedAt = time.Now()

	update := bson.M{
		"$set": bson.M{
			"name":        category.Name,
			"slug":        category.Slug,
			"description": category.Description,
			"parent_id":   category.ParentID,
			"image":       category.Image,
			"icon":        category.Icon,
			"sort_order":  category.SortOrder,
			"is_active":   category.IsActive,
			"metadata":    category.Metadata,
			"updated_at":  category.UpdatedAt,
		},
	}

	result, err := r.collection.UpdateOne(ctx, bson.M{"_id": objectID}, update)
	if err != nil {
		return fmt.Errorf("failed to update category: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("category not found")
	}

	return nil
}

// Delete deletes a category (soft delete)
func (r *CategoryRepository) Delete(ctx context.Context, id string) error {
	objectID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid category ID: %w", err)
	}

	update := bson.M{
		"$set": bson.M{
			"is_active":  false,
			"updated_at": time.Now(),
		},
	}

	result, err := r.collection.UpdateOne(ctx, bson.M{"_id": objectID}, update)
	if err != nil {
		return fmt.Errorf("failed to delete category: %w", err)
	}

	if result.MatchedCount == 0 {
		return fmt.Errorf("category not found")
	}

	return nil
}

// List retrieves categories with filtering, sorting, and pagination
func (r *CategoryRepository) List(ctx context.Context, filter *models.CategoryFilter, sort *models.CategorySort, limit, offset int) ([]*models.Category, int64, error) {
	// Build filter
	mongoFilter := bson.M{}

	if filter != nil {
		if filter.ParentID != nil {
			if filter.ParentID.IsZero() {
				mongoFilter["parent_id"] = bson.M{"$exists": false}
			} else {
				mongoFilter["parent_id"] = *filter.ParentID
			}
		}
		if filter.IsActive != nil {
			mongoFilter["is_active"] = *filter.IsActive
		}
		if filter.Search != "" {
			mongoFilter["$text"] = bson.M{"$search": filter.Search}
		}
	}

	// Build sort
	mongoSort := bson.D{}
	if sort != nil {
		switch sort.Field {
		case "name":
			mongoSort = append(mongoSort, bson.E{Key: "name", Value: getSortDirection(sort.Order)})
		case "sort_order":
			mongoSort = append(mongoSort, bson.E{Key: "sort_order", Value: getSortDirection(sort.Order)})
		case "created_at":
			mongoSort = append(mongoSort, bson.E{Key: "created_at", Value: getSortDirection(sort.Order)})
		default:
			mongoSort = append(mongoSort, bson.E{Key: "sort_order", Value: 1})
		}
	} else {
		mongoSort = append(mongoSort, bson.E{Key: "sort_order", Value: 1})
	}

	// Get total count
	total, err := r.collection.CountDocuments(ctx, mongoFilter)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to count categories: %w", err)
	}

	// Find categories
	findOptions := options.Find()
	findOptions.SetSort(mongoSort)
	findOptions.SetLimit(int64(limit))
	findOptions.SetSkip(int64(offset))

	cursor, err := r.collection.Find(ctx, mongoFilter, findOptions)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to find categories: %w", err)
	}
	defer cursor.Close(ctx)

	var categories []*models.Category
	for cursor.Next(ctx) {
		var category models.Category
		if err := cursor.Decode(&category); err != nil {
			return nil, 0, fmt.Errorf("failed to decode category: %w", err)
		}
		categories = append(categories, &category)
	}

	if err := cursor.Err(); err != nil {
		return nil, 0, fmt.Errorf("cursor error: %w", err)
	}

	return categories, total, nil
}

// GetRootCategories retrieves root categories (categories without parent)
func (r *CategoryRepository) GetRootCategories(ctx context.Context) ([]*models.Category, error) {
	filter := bson.M{
		"$or": []bson.M{
			{"parent_id": bson.M{"$exists": false}},
			{"parent_id": ""},
		},
		"is_active": true,
	}

	findOptions := options.Find()
	findOptions.SetSort(bson.D{{Key: "sort_order", Value: 1}})

	cursor, err := r.collection.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, fmt.Errorf("failed to find root categories: %w", err)
	}
	defer cursor.Close(ctx)

	var categories []*models.Category
	for cursor.Next(ctx) {
		var category models.Category
		if err := cursor.Decode(&category); err != nil {
			return nil, fmt.Errorf("failed to decode category: %w", err)
		}
		categories = append(categories, &category)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return categories, nil
}

// GetChildCategories retrieves child categories of a parent category
func (r *CategoryRepository) GetChildCategories(ctx context.Context, parentID string) ([]*models.Category, error) {
	filter := bson.M{
		"parent_id": parentID,
		"is_active": true,
	}

	findOptions := options.Find()
	findOptions.SetSort(bson.D{{Key: "sort_order", Value: 1}})

	cursor, err := r.collection.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, fmt.Errorf("failed to find child categories: %w", err)
	}
	defer cursor.Close(ctx)

	var categories []*models.Category
	for cursor.Next(ctx) {
		var category models.Category
		if err := cursor.Decode(&category); err != nil {
			return nil, fmt.Errorf("failed to decode category: %w", err)
		}
		categories = append(categories, &category)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	return categories, nil
}

// GetCategoryTree retrieves the complete category tree
func (r *CategoryRepository) GetCategoryTree(ctx context.Context) ([]*models.CategoryTree, error) {
	// Get all active categories
	filter := bson.M{"is_active": true}
	findOptions := options.Find()
	findOptions.SetSort(bson.D{{Key: "sort_order", Value: 1}})

	cursor, err := r.collection.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, fmt.Errorf("failed to find categories: %w", err)
	}
	defer cursor.Close(ctx)

	var categories []*models.Category
	for cursor.Next(ctx) {
		var category models.Category
		if err := cursor.Decode(&category); err != nil {
			return nil, fmt.Errorf("failed to decode category: %w", err)
		}
		categories = append(categories, &category)
	}

	if err := cursor.Err(); err != nil {
		return nil, fmt.Errorf("cursor error: %w", err)
	}

	// Build category tree
	return r.buildCategoryTree(categories), nil
}

// buildCategoryTree builds a hierarchical category tree
func (r *CategoryRepository) buildCategoryTree(categories []*models.Category) []*models.CategoryTree {
	categoryMap := make(map[string]*models.CategoryTree)
	var rootCategories []*models.CategoryTree

	// Create category tree nodes
	for _, category := range categories {
		treeNode := &models.CategoryTree{
			Category: *category,
			Children: []models.CategoryTree{},
		}
		categoryMap[category.ID.Hex()] = treeNode
	}

	// Build tree structure
	for _, category := range categories {
		treeNode := categoryMap[category.ID.Hex()]
		
		if category.ParentID == nil {
			// Root category
			rootCategories = append(rootCategories, treeNode)
		} else {
			// Child category
			if parent, exists := categoryMap[category.ParentID.Hex()]; exists {
				parent.Children = append(parent.Children, models.CategoryTree{
					Category: treeNode.Category,
					Children: treeNode.Children,
				})
			}
		}
	}

	return rootCategories
}

// GetCategoryPath retrieves the path from root to a specific category
func (r *CategoryRepository) GetCategoryPath(ctx context.Context, categoryID string) ([]*models.Category, error) {
	var path []*models.Category
	currentID := categoryID

	for currentID != "" {
		category, err := r.GetByID(ctx, currentID)
		if err != nil {
			return nil, fmt.Errorf("failed to get category in path: %w", err)
		}
		if category == nil {
			break
		}

		// Prepend to path to get correct order (root to leaf)
		path = append([]*models.Category{category}, path...)
		if category.ParentID != nil {
			currentID = category.ParentID.Hex()
		} else {
			currentID = ""
		}
	}

	return path, nil
}

// HasChildren checks if a category has child categories
func (r *CategoryRepository) HasChildren(ctx context.Context, categoryID string) (bool, error) {
	count, err := r.collection.CountDocuments(ctx, bson.M{
		"parent_id": categoryID,
		"is_active": true,
	})
	if err != nil {
		return false, fmt.Errorf("failed to check for child categories: %w", err)
	}

	return count > 0, nil
}

// Search performs text search on categories
func (r *CategoryRepository) Search(ctx context.Context, query string, limit, offset int) ([]*models.Category, int64, error) {
	filter := bson.M{
		"$text":     bson.M{"$search": query},
		"is_active": true,
	}

	// Get total count
	total, err := r.collection.CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to count search results: %w", err)
	}

	// Find categories with text score
	findOptions := options.Find()
	findOptions.SetSort(bson.D{{Key: "score", Value: bson.M{"$meta": "textScore"}}})
	findOptions.SetLimit(int64(limit))
	findOptions.SetSkip(int64(offset))
	findOptions.SetProjection(bson.M{"score": bson.M{"$meta": "textScore"}})

	cursor, err := r.collection.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to search categories: %w", err)
	}
	defer cursor.Close(ctx)

	var categories []*models.Category
	for cursor.Next(ctx) {
		var category models.Category
		if err := cursor.Decode(&category); err != nil {
			return nil, 0, fmt.Errorf("failed to decode category: %w", err)
		}
		categories = append(categories, &category)
	}

	if err := cursor.Err(); err != nil {
		return nil, 0, fmt.Errorf("cursor error: %w", err)
	}

	return categories, total, nil
}