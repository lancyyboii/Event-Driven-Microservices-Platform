package service

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/sirupsen/logrus"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"product-service/internal/models"
	"product-service/internal/repository"
	"product-service/pkg/events"
	"product-service/pkg/validation"
	sharedEvents "github.com/platform/shared-events"
)

// CategoryService handles category business logic
type CategoryService struct {
	categoryRepo   *repository.CategoryRepository
	productRepo    *repository.ProductRepository
	eventPublisher *events.Publisher
	validator      *validation.Validator
	logger         *logrus.Logger
}

// NewCategoryService creates a new category service
func NewCategoryService(
	categoryRepo *repository.CategoryRepository,
	productRepo *repository.ProductRepository,
	eventPublisher *events.Publisher,
	validator *validation.Validator,
	logger *logrus.Logger,
) *CategoryService {
	return &CategoryService{
		categoryRepo:   categoryRepo,
		productRepo:    productRepo,
		eventPublisher: eventPublisher,
		validator:      validator,
		logger:         logger,
	}
}

// CreateCategory creates a new category
func (s *CategoryService) CreateCategory(ctx context.Context, req *models.CreateCategoryRequest) (*models.Category, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Generate slug if not provided
	slug := req.Slug
	if slug == "" {
		slug = s.generateSlug(req.Name)
	}

	// Check if slug already exists
	existingCategory, err := s.categoryRepo.GetBySlug(ctx, slug)
	if err != nil {
		return nil, fmt.Errorf("failed to check slug uniqueness: %w", err)
	}
	if existingCategory != nil {
		return nil, fmt.Errorf("category with slug %s already exists", slug)
	}

	// Validate parent category exists if specified
	var parentObjectID *primitive.ObjectID
	if req.ParentID != nil && *req.ParentID != "" {
		parentCategory, err := s.categoryRepo.GetByID(ctx, *req.ParentID)
		if err != nil {
			return nil, fmt.Errorf("failed to validate parent category: %w", err)
		}
		if parentCategory == nil {
			return nil, fmt.Errorf("parent category not found: %s", *req.ParentID)
		}
		// Convert string ID to ObjectID
		objID, err := primitive.ObjectIDFromHex(*req.ParentID)
		if err != nil {
			return nil, fmt.Errorf("invalid parent category ID: %w", err)
		}
		parentObjectID = &objID
	}

	// Create category
	category := &models.Category{
		Name:        req.Name,
		Slug:        slug,
		Description: req.Description,
		ParentID:    parentObjectID,
		Image:       req.Image,
		Icon:        req.Icon,
		SortOrder:   req.SortOrder,
		IsActive:    true,
		Metadata:    req.Metadata,
		CreatedBy:   "system", // TODO: Get from context/auth
		UpdatedBy:   "system", // TODO: Get from context/auth
	}

	err = s.categoryRepo.Create(ctx, category)
	if err != nil {
		return nil, fmt.Errorf("failed to create category: %w", err)
	}

	// Publish category created event
	eventData := &models.CategoryCreatedEventData{
		CategoryID:  category.ID,
		Name:        category.Name,
		Slug:        category.Slug,
		ParentID:    category.ParentID,
		IsActive:    category.IsActive,
		CreatedBy:   category.CreatedBy,
		CreatedAt:   category.CreatedAt,
	}

	event := sharedEvents.CreateBaseEvent(
		string(models.CategoryCreatedEvent),
		"product-service",
		category.ID.Hex(),
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "product-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish category created event")
	}

	s.logger.WithFields(logrus.Fields{
		"category_id": category.ID.Hex(),
		"name":        category.Name,
		"slug":        category.Slug,
	}).Info("Category created successfully")

	return category, nil
}

// GetCategory retrieves a category by ID
func (s *CategoryService) GetCategory(ctx context.Context, id string) (*models.Category, error) {
	category, err := s.categoryRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get category: %w", err)
	}

	if category == nil {
		return nil, fmt.Errorf("category not found")
	}

	return category, nil
}

// GetCategoryBySlug retrieves a category by slug
func (s *CategoryService) GetCategoryBySlug(ctx context.Context, slug string) (*models.Category, error) {
	category, err := s.categoryRepo.GetBySlug(ctx, slug)
	if err != nil {
		return nil, fmt.Errorf("failed to get category by slug: %w", err)
	}

	if category == nil {
		return nil, fmt.Errorf("category not found")
	}

	return category, nil
}

// UpdateCategory updates a category
func (s *CategoryService) UpdateCategory(ctx context.Context, id string, req *models.UpdateCategoryRequest) (*models.Category, error) {
	// Validate request
	if err := s.validator.Validate(req); err != nil {
		return nil, fmt.Errorf("validation failed: %w", err)
	}

	// Get existing category
	existingCategory, err := s.categoryRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("failed to get existing category: %w", err)
	}
	if existingCategory == nil {
		return nil, fmt.Errorf("category not found")
	}

	// Check slug uniqueness if changed
	if req.Slug != nil && *req.Slug != "" && *req.Slug != existingCategory.Slug {
		slugCategory, err := s.categoryRepo.GetBySlug(ctx, *req.Slug)
		if err != nil {
			return nil, fmt.Errorf("failed to check slug uniqueness: %w", err)
		}
		if slugCategory != nil {
			return nil, fmt.Errorf("category with slug %s already exists", *req.Slug)
		}
	}

	// Validate parent category if changed
	if req.ParentID != nil && *req.ParentID != "" {
		// Convert string ParentID to ObjectID for comparison
		var newParentOID *primitive.ObjectID
		if *req.ParentID != "" {
			oid, err := primitive.ObjectIDFromHex(*req.ParentID)
			if err != nil {
				return nil, fmt.Errorf("invalid parent ID format: %w", err)
			}
			newParentOID = &oid
		}
		
		// Check if parent ID actually changed
		if (existingCategory.ParentID == nil && newParentOID != nil) ||
		   (existingCategory.ParentID != nil && newParentOID == nil) ||
		   (existingCategory.ParentID != nil && newParentOID != nil && *existingCategory.ParentID != *newParentOID) {
			
			// Check for circular reference
			if *req.ParentID == id {
			return nil, fmt.Errorf("category cannot be its own parent")
		}

			// Check if new parent exists
			parentCategory, err := s.categoryRepo.GetByID(ctx, *req.ParentID)
			if err != nil {
				return nil, fmt.Errorf("failed to validate parent category: %w", err)
			}
			if parentCategory == nil {
				return nil, fmt.Errorf("parent category not found: %s", *req.ParentID)
			}

			// Check for circular reference in hierarchy
			if s.wouldCreateCircularReference(ctx, id, *req.ParentID) {
				return nil, fmt.Errorf("circular reference detected in category hierarchy")
			}
		}
	}

	// Update category fields
	updatedCategory := *existingCategory
	if req.Name != nil && *req.Name != "" {
		updatedCategory.Name = *req.Name
		// Auto-generate slug if name changed and slug not provided
		if req.Slug == nil || *req.Slug == "" {
			updatedCategory.Slug = s.generateSlug(*req.Name)
		}
	}
	if req.Slug != nil && *req.Slug != "" {
		updatedCategory.Slug = *req.Slug
	}
	if req.Description != nil && *req.Description != "" {
		updatedCategory.Description = *req.Description
	}
	if req.ParentID != nil && *req.ParentID != "" {
		// Convert string to ObjectID
		oid, err := primitive.ObjectIDFromHex(*req.ParentID)
		if err != nil {
			return nil, fmt.Errorf("invalid parent ID format: %w", err)
		}
		updatedCategory.ParentID = &oid
	}
	if req.Image != nil && *req.Image != "" {
		updatedCategory.Image = *req.Image
	}
	if req.Icon != nil && *req.Icon != "" {
		updatedCategory.Icon = *req.Icon
	}
	if req.SortOrder != nil {
		updatedCategory.SortOrder = *req.SortOrder
	}
	if req.IsActive != nil {
		updatedCategory.IsActive = *req.IsActive
	}
	if req.Metadata != nil {
		updatedCategory.Metadata = req.Metadata
	}
	updatedCategory.UpdatedBy = "system" // TODO: Get from authentication context
	updatedCategory.UpdatedAt = time.Now()

	err = s.categoryRepo.Update(ctx, id, &updatedCategory)
	if err != nil {
		return nil, fmt.Errorf("failed to update category: %w", err)
	}

	// Publish category updated event
	eventData := &models.CategoryUpdatedEventData{
		CategoryID: updatedCategory.ID,
		Name:       updatedCategory.Name,
		Slug:       updatedCategory.Slug,
		ParentID:   updatedCategory.ParentID,
		IsActive:   updatedCategory.IsActive,
		UpdatedBy:  updatedCategory.UpdatedBy,
		UpdatedAt:  updatedCategory.UpdatedAt,
		Changes:    s.getCategoryChanges(existingCategory, &updatedCategory),
	}

	event := sharedEvents.CreateBaseEvent(
		string(models.CategoryUpdatedEvent),
		"product-service",
		updatedCategory.ID.Hex(),
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "product-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish category updated event")
	}

	s.logger.WithFields(logrus.Fields{
		"category_id": updatedCategory.ID.Hex(),
		"name":        updatedCategory.Name,
		"slug":        updatedCategory.Slug,
	}).Info("Category updated successfully")

	return &updatedCategory, nil
}

// DeleteCategory deletes a category (soft delete)
func (s *CategoryService) DeleteCategory(ctx context.Context, id string, deletedBy string) error {
	// Get existing category
	existingCategory, err := s.categoryRepo.GetByID(ctx, id)
	if err != nil {
		return fmt.Errorf("failed to get existing category: %w", err)
	}
	if existingCategory == nil {
		return fmt.Errorf("category not found")
	}

	// Check if category has children
	hasChildren, err := s.categoryRepo.HasChildren(ctx, id)
	if err != nil {
		return fmt.Errorf("failed to check for child categories: %w", err)
	}
	if hasChildren {
		return fmt.Errorf("cannot delete category with child categories")
	}

	// Check if category has products
	products, err := s.productRepo.GetByCategory(ctx, id, 1, 0)
	if err != nil {
		return fmt.Errorf("failed to check for products in category: %w", err)
	}
	if len(products) > 0 {
		return fmt.Errorf("cannot delete category with products")
	}

	err = s.categoryRepo.Delete(ctx, id)
	if err != nil {
		return fmt.Errorf("failed to delete category: %w", err)
	}

	// Publish category deleted event
	eventData := &models.CategoryDeletedEventData{
		CategoryID: existingCategory.ID,
		Name:       existingCategory.Name,
		Slug:       existingCategory.Slug,
		DeletedBy:  deletedBy,
		DeletedAt:  time.Now(),
	}

	event := sharedEvents.CreateBaseEvent(
		string(models.CategoryDeletedEvent),
		"product-service",
		existingCategory.ID.Hex(),
		eventData,
	)

	err = s.eventPublisher.PublishEvent(ctx, "product-events", event)
	if err != nil {
		s.logger.WithError(err).Error("Failed to publish category deleted event")
	}

	s.logger.WithFields(logrus.Fields{
		"category_id": existingCategory.ID.Hex(),
		"name":        existingCategory.Name,
		"slug":        existingCategory.Slug,
	}).Info("Category deleted successfully")

	return nil
}

// ListCategories retrieves categories with filtering, sorting, and pagination
func (s *CategoryService) ListCategories(ctx context.Context, filter *models.CategoryFilter, sort *models.CategorySort, limit, offset int) (*models.CategoryListResponse, error) {
	categories, total, err := s.categoryRepo.List(ctx, filter, sort, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to list categories: %w", err)
	}

	// Convert categories to CategoryResponse
	categoryResponses := make([]models.CategoryResponse, len(categories))
	for i, category := range categories {
		categoryResponses[i] = models.CategoryResponse{
			Category:     *category,
			ProductCount: 0, // TODO: Implement product count
		}
	}

	page := (offset / limit) + 1
	totalPages := int((total + int64(limit) - 1) / int64(limit))

	return &models.CategoryListResponse{
		Categories: categoryResponses,
		Total:      total,
		Page:       page,
		PageSize:   limit,
		TotalPages: totalPages,
	}, nil
}

// GetRootCategories retrieves root categories (no parent)
func (s *CategoryService) GetRootCategories(ctx context.Context, limit, offset int) ([]*models.Category, error) {
	categories, err := s.categoryRepo.GetRootCategories(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get root categories: %w", err)
	}

	return categories, nil
}

// GetChildCategories retrieves child categories of a parent
func (s *CategoryService) GetChildCategories(ctx context.Context, parentID string, limit, offset int) ([]*models.Category, error) {
	// Validate parent category exists
	parentCategory, err := s.categoryRepo.GetByID(ctx, parentID)
	if err != nil {
		return nil, fmt.Errorf("failed to validate parent category: %w", err)
	}
	if parentCategory == nil {
		return nil, fmt.Errorf("parent category not found: %s", parentID)
	}

	categories, err := s.categoryRepo.GetChildCategories(ctx, parentID)
	if err != nil {
		return nil, fmt.Errorf("failed to get child categories: %w", err)
	}

	return categories, nil
}

// GetCategoryTree retrieves the complete category tree
func (s *CategoryService) GetCategoryTree(ctx context.Context) (*models.CategoryTreeResponse, error) {
	tree, err := s.categoryRepo.GetCategoryTree(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get category tree: %w", err)
	}

	return &models.CategoryTreeResponse{
		Categories: tree,
	}, nil
}

// GetCategoryPath retrieves the path from root to a category
func (s *CategoryService) GetCategoryPath(ctx context.Context, categoryID string) ([]*models.Category, error) {
	// Validate category exists
	category, err := s.categoryRepo.GetByID(ctx, categoryID)
	if err != nil {
		return nil, fmt.Errorf("failed to validate category: %w", err)
	}
	if category == nil {
		return nil, fmt.Errorf("category not found: %s", categoryID)
	}

	path, err := s.categoryRepo.GetCategoryPath(ctx, categoryID)
	if err != nil {
		return nil, fmt.Errorf("failed to get category path: %w", err)
	}

	return path, nil
}

// SearchCategories performs text search on categories
func (s *CategoryService) SearchCategories(ctx context.Context, query string, limit, offset int) (*models.CategoryListResponse, error) {
	categories, total, err := s.categoryRepo.Search(ctx, query, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to search categories: %w", err)
	}

	// Convert categories to CategoryResponse
	categoryResponses := make([]models.CategoryResponse, len(categories))
	for i, category := range categories {
		categoryResponses[i] = models.CategoryResponse{
			Category:     *category,
			ProductCount: 0, // TODO: Implement product count
		}
	}

	page := (offset / limit) + 1
	totalPages := int((total + int64(limit) - 1) / int64(limit))

	return &models.CategoryListResponse{
		Categories: categoryResponses,
		Total:      total,
		Page:       page,
		PageSize:   limit,
		TotalPages: totalPages,
	}, nil
}

// generateSlug generates a URL-friendly slug from a name
func (s *CategoryService) generateSlug(name string) string {
	// Convert to lowercase
	slug := strings.ToLower(name)
	
	// Replace spaces and special characters with hyphens
	slug = strings.ReplaceAll(slug, " ", "-")
	slug = strings.ReplaceAll(slug, "_", "-")
	
	// Remove multiple consecutive hyphens
	for strings.Contains(slug, "--") {
		slug = strings.ReplaceAll(slug, "--", "-")
	}
	
	// Trim hyphens from start and end
	slug = strings.Trim(slug, "-")
	
	return slug
}

// wouldCreateCircularReference checks if setting parentID would create a circular reference
func (s *CategoryService) wouldCreateCircularReference(ctx context.Context, categoryID, parentID string) bool {
	// Get the path from root to the proposed parent
	path, err := s.categoryRepo.GetCategoryPath(ctx, parentID)
	if err != nil {
		return false // Assume no circular reference if we can't check
	}

	// Check if categoryID is already in the path
	for _, category := range path {
		if category.ID.Hex() == categoryID {
			return true
		}
	}

	return false
}

// getCategoryChanges compares two categories and returns the changes
func (s *CategoryService) getCategoryChanges(old, new *models.Category) map[string]interface{} {
	changes := make(map[string]interface{})

	if old.Name != new.Name {
		changes["name"] = map[string]interface{}{
			"old": old.Name,
			"new": new.Name,
		}
	}
	if old.Slug != new.Slug {
		changes["slug"] = map[string]interface{}{
			"old": old.Slug,
			"new": new.Slug,
		}
	}
	if old.Description != new.Description {
		changes["description"] = map[string]interface{}{
			"old": old.Description,
			"new": new.Description,
		}
	}
	if old.ParentID != new.ParentID {
		changes["parent_id"] = map[string]interface{}{
			"old": old.ParentID,
			"new": new.ParentID,
		}
	}
	if old.Image != new.Image {
		changes["image"] = map[string]interface{}{
			"old": old.Image,
			"new": new.Image,
		}
	}
	if old.Icon != new.Icon {
		changes["icon"] = map[string]interface{}{
			"old": old.Icon,
			"new": new.Icon,
		}
	}
	if old.SortOrder != new.SortOrder {
		changes["sort_order"] = map[string]interface{}{
			"old": old.SortOrder,
			"new": new.SortOrder,
		}
	}
	if old.IsActive != new.IsActive {
		changes["is_active"] = map[string]interface{}{
			"old": old.IsActive,
			"new": new.IsActive,
		}
	}

	return changes
}