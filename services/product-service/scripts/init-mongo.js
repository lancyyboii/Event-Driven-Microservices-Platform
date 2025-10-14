// MongoDB initialization script for Product Service

// Switch to the product_service database
db = db.getSiblingDB('product_service');

// Create collections with validation schemas
db.createCollection('products', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'sku', 'price', 'category_id', 'status', 'created_at', 'updated_at'],
      properties: {
        _id: { bsonType: 'objectId' },
        name: { bsonType: 'string', minLength: 1, maxLength: 255 },
        description: { bsonType: 'string', maxLength: 2000 },
        sku: { bsonType: 'string', pattern: '^[A-Z0-9-]+$' },
        price: { bsonType: 'number', minimum: 0 },
        compare_price: { bsonType: 'number', minimum: 0 },
        cost_price: { bsonType: 'number', minimum: 0 },
        category_id: { bsonType: 'objectId' },
        brand: { bsonType: 'string', maxLength: 100 },
        tags: { bsonType: 'array', items: { bsonType: 'string' } },
        images: { bsonType: 'array', items: { bsonType: 'string' } },
        weight: { bsonType: 'number', minimum: 0 },
        dimensions: {
          bsonType: 'object',
          properties: {
            length: { bsonType: 'number', minimum: 0 },
            width: { bsonType: 'number', minimum: 0 },
            height: { bsonType: 'number', minimum: 0 }
          }
        },
        status: { enum: ['active', 'inactive', 'draft', 'archived'] },
        is_digital: { bsonType: 'bool' },
        requires_shipping: { bsonType: 'bool' },
        is_taxable: { bsonType: 'bool' },
        metadata: { bsonType: 'object' },
        created_at: { bsonType: 'date' },
        updated_at: { bsonType: 'date' },
        deleted_at: { bsonType: ['date', 'null'] }
      }
    }
  }
});

db.createCollection('categories', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'slug', 'active', 'created_at', 'updated_at'],
      properties: {
        _id: { bsonType: 'objectId' },
        name: { bsonType: 'string', minLength: 1, maxLength: 255 },
        slug: { bsonType: 'string', pattern: '^[a-z0-9-]+$' },
        description: { bsonType: 'string', maxLength: 1000 },
        parent_id: { bsonType: ['objectId', 'null'] },
        image: { bsonType: 'string' },
        icon: { bsonType: 'string' },
        sort_order: { bsonType: 'int', minimum: 0 },
        active: { bsonType: 'bool' },
        metadata: { bsonType: 'object' },
        created_at: { bsonType: 'date' },
        updated_at: { bsonType: 'date' },
        deleted_at: { bsonType: ['date', 'null'] }
      }
    }
  }
});

db.createCollection('inventory', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['product_id', 'current_quantity', 'created_at', 'updated_at'],
      properties: {
        _id: { bsonType: 'objectId' },
        product_id: { bsonType: 'objectId' },
        current_quantity: { bsonType: 'int', minimum: 0 },
        reserved_quantity: { bsonType: 'int', minimum: 0 },
        min_stock: { bsonType: 'int', minimum: 0 },
        max_stock: { bsonType: 'int', minimum: 0 },
        reorder_point: { bsonType: 'int', minimum: 0 },
        reorder_quantity: { bsonType: 'int', minimum: 0 },
        location: { bsonType: 'string', maxLength: 100 },
        warehouse: { bsonType: 'string', maxLength: 100 },
        supplier: { bsonType: 'string', maxLength: 100 },
        cost: { bsonType: 'number', minimum: 0 },
        last_restocked: { bsonType: ['date', 'null'] },
        created_at: { bsonType: 'date' },
        updated_at: { bsonType: 'date' }
      }
    }
  }
});

// Create indexes for better performance
print('Creating indexes...');

// Products indexes
db.products.createIndex({ 'sku': 1 }, { unique: true });
db.products.createIndex({ 'category_id': 1 });
db.products.createIndex({ 'status': 1 });
db.products.createIndex({ 'name': 'text', 'description': 'text', 'tags': 'text' });
db.products.createIndex({ 'created_at': -1 });
db.products.createIndex({ 'updated_at': -1 });
db.products.createIndex({ 'deleted_at': 1 }, { sparse: true });

// Categories indexes
db.categories.createIndex({ 'slug': 1 }, { unique: true });
db.categories.createIndex({ 'parent_id': 1 });
db.categories.createIndex({ 'active': 1 });
db.categories.createIndex({ 'sort_order': 1 });
db.categories.createIndex({ 'name': 'text', 'description': 'text' });
db.categories.createIndex({ 'deleted_at': 1 }, { sparse: true });

// Inventory indexes
db.inventory.createIndex({ 'product_id': 1 }, { unique: true });
db.inventory.createIndex({ 'warehouse': 1 });
db.inventory.createIndex({ 'current_quantity': 1 });
db.inventory.createIndex({ 'min_stock': 1 });
db.inventory.createIndex({ 'last_restocked': -1 });

// Insert sample data
print('Inserting sample data...');

// Sample categories
const electronicsId = ObjectId();
const clothingId = ObjectId();
const booksId = ObjectId();

db.categories.insertMany([
  {
    _id: electronicsId,
    name: 'Electronics',
    slug: 'electronics',
    description: 'Electronic devices and gadgets',
    parent_id: null,
    image: '/images/categories/electronics.jpg',
    icon: 'electronics',
    sort_order: 1,
    active: true,
    metadata: {},
    created_at: new Date(),
    updated_at: new Date()
  },
  {
    _id: clothingId,
    name: 'Clothing',
    slug: 'clothing',
    description: 'Fashion and apparel',
    parent_id: null,
    image: '/images/categories/clothing.jpg',
    icon: 'clothing',
    sort_order: 2,
    active: true,
    metadata: {},
    created_at: new Date(),
    updated_at: new Date()
  },
  {
    _id: booksId,
    name: 'Books',
    slug: 'books',
    description: 'Books and literature',
    parent_id: null,
    image: '/images/categories/books.jpg',
    icon: 'book',
    sort_order: 3,
    active: true,
    metadata: {},
    created_at: new Date(),
    updated_at: new Date()
  }
]);

// Sample products
const product1Id = ObjectId();
const product2Id = ObjectId();
const product3Id = ObjectId();

db.products.insertMany([
  {
    _id: product1Id,
    name: 'Wireless Bluetooth Headphones',
    description: 'High-quality wireless headphones with noise cancellation',
    sku: 'WBH-001',
    price: 199.99,
    compare_price: 249.99,
    cost_price: 120.00,
    category_id: electronicsId,
    brand: 'TechBrand',
    tags: ['wireless', 'bluetooth', 'headphones', 'audio'],
    images: ['/images/products/headphones-1.jpg', '/images/products/headphones-2.jpg'],
    weight: 0.3,
    dimensions: {
      length: 20,
      width: 18,
      height: 8
    },
    status: 'active',
    is_digital: false,
    requires_shipping: true,
    is_taxable: true,
    metadata: {
      warranty: '2 years',
      color: 'Black'
    },
    created_at: new Date(),
    updated_at: new Date()
  },
  {
    _id: product2Id,
    name: 'Cotton T-Shirt',
    description: 'Comfortable 100% cotton t-shirt',
    sku: 'CTS-001',
    price: 29.99,
    compare_price: 39.99,
    cost_price: 15.00,
    category_id: clothingId,
    brand: 'FashionBrand',
    tags: ['cotton', 't-shirt', 'casual', 'clothing'],
    images: ['/images/products/tshirt-1.jpg'],
    weight: 0.2,
    dimensions: {
      length: 30,
      width: 25,
      height: 1
    },
    status: 'active',
    is_digital: false,
    requires_shipping: true,
    is_taxable: true,
    metadata: {
      size: 'M',
      color: 'Blue',
      material: '100% Cotton'
    },
    created_at: new Date(),
    updated_at: new Date()
  },
  {
    _id: product3Id,
    name: 'Digital Marketing eBook',
    description: 'Complete guide to digital marketing strategies',
    sku: 'DME-001',
    price: 19.99,
    compare_price: 29.99,
    cost_price: 5.00,
    category_id: booksId,
    brand: 'EduPublisher',
    tags: ['ebook', 'marketing', 'digital', 'business'],
    images: ['/images/products/ebook-cover.jpg'],
    weight: 0,
    dimensions: {
      length: 0,
      width: 0,
      height: 0
    },
    status: 'active',
    is_digital: true,
    requires_shipping: false,
    is_taxable: false,
    metadata: {
      format: 'PDF',
      pages: 250,
      language: 'English'
    },
    created_at: new Date(),
    updated_at: new Date()
  }
]);

// Sample inventory
db.inventory.insertMany([
  {
    product_id: product1Id,
    current_quantity: 50,
    reserved_quantity: 5,
    min_stock: 10,
    max_stock: 100,
    reorder_point: 15,
    reorder_quantity: 25,
    location: 'A1-B2',
    warehouse: 'Main Warehouse',
    supplier: 'TechSupplier Inc',
    cost: 120.00,
    last_restocked: new Date(),
    created_at: new Date(),
    updated_at: new Date()
  },
  {
    product_id: product2Id,
    current_quantity: 100,
    reserved_quantity: 10,
    min_stock: 20,
    max_stock: 200,
    reorder_point: 30,
    reorder_quantity: 50,
    location: 'B1-C3',
    warehouse: 'Main Warehouse',
    supplier: 'Fashion Supplier Ltd',
    cost: 15.00,
    last_restocked: new Date(),
    created_at: new Date(),
    updated_at: new Date()
  },
  {
    product_id: product3Id,
    current_quantity: 999999,
    reserved_quantity: 0,
    min_stock: 0,
    max_stock: 999999,
    reorder_point: 0,
    reorder_quantity: 0,
    location: 'Digital',
    warehouse: 'Digital Warehouse',
    supplier: 'Internal',
    cost: 5.00,
    last_restocked: new Date(),
    created_at: new Date(),
    updated_at: new Date()
  }
]);

print('Database initialization completed successfully!');
print('Created collections: products, categories, inventory');
print('Created indexes for optimal performance');
print('Inserted sample data for testing');