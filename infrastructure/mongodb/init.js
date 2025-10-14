// MongoDB initialization script for microservices
// This script creates databases, collections, and sample data

// Switch to ecommerce database
db = db.getSiblingDB('ecommerce');

// Create collections for Product Service
db.createCollection('products');
db.createCollection('categories');
db.createCollection('inventory');

// Create collections for Analytics Service
db.createCollection('events');
db.createCollection('user_analytics');
db.createCollection('product_analytics');
db.createCollection('order_analytics');
db.createCollection('revenue_analytics');

// Create indexes for better performance
// Product Service indexes
db.products.createIndex({ "sku": 1 }, { unique: true });
db.products.createIndex({ "name": "text", "description": "text" });
db.products.createIndex({ "category": 1 });
db.products.createIndex({ "price": 1 });
db.products.createIndex({ "createdAt": 1 });
db.products.createIndex({ "isActive": 1 });

db.categories.createIndex({ "name": 1 }, { unique: true });
db.categories.createIndex({ "slug": 1 }, { unique: true });

db.inventory.createIndex({ "productId": 1 }, { unique: true });
db.inventory.createIndex({ "quantity": 1 });

// Analytics Service indexes
db.events.createIndex({ "eventType": 1 });
db.events.createIndex({ "timestamp": 1 });
db.events.createIndex({ "userId": 1 });
db.events.createIndex({ "aggregateId": 1 });
db.events.createIndex({ "eventType": 1, "timestamp": 1 });

db.user_analytics.createIndex({ "userId": 1 }, { unique: true });
db.user_analytics.createIndex({ "lastActivity": 1 });

db.product_analytics.createIndex({ "productId": 1 }, { unique: true });
db.product_analytics.createIndex({ "views": 1 });
db.product_analytics.createIndex({ "purchases": 1 });

db.order_analytics.createIndex({ "date": 1 });
db.order_analytics.createIndex({ "status": 1 });

db.revenue_analytics.createIndex({ "date": 1 });
db.revenue_analytics.createIndex({ "period": 1 });

// Insert sample categories
db.categories.insertMany([
  {
    _id: ObjectId(),
    name: "Electronics",
    slug: "electronics",
    description: "Electronic devices and gadgets",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: ObjectId(),
    name: "Clothing",
    slug: "clothing",
    description: "Fashion and apparel",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: ObjectId(),
    name: "Books",
    slug: "books",
    description: "Books and literature",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: ObjectId(),
    name: "Home & Garden",
    slug: "home-garden",
    description: "Home improvement and gardening",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  }
]);

// Insert sample products
const electronicsCategory = db.categories.findOne({ slug: "electronics" });
const clothingCategory = db.categories.findOne({ slug: "clothing" });
const booksCategory = db.categories.findOne({ slug: "books" });

db.products.insertMany([
  {
    _id: ObjectId(),
    sku: "LAPTOP-001",
    name: "Gaming Laptop Pro",
    description: "High-performance gaming laptop with RTX graphics",
    price: 1299.99,
    category: electronicsCategory._id,
    categoryName: "Electronics",
    images: [
      "https://example.com/laptop1.jpg",
      "https://example.com/laptop2.jpg"
    ],
    specifications: {
      processor: "Intel i7-12700H",
      memory: "16GB DDR4",
      storage: "1TB SSD",
      graphics: "RTX 3070"
    },
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: ObjectId(),
    sku: "PHONE-001",
    name: "Smartphone X",
    description: "Latest smartphone with advanced camera",
    price: 899.99,
    category: electronicsCategory._id,
    categoryName: "Electronics",
    images: [
      "https://example.com/phone1.jpg"
    ],
    specifications: {
      display: "6.7 inch OLED",
      camera: "108MP Triple Camera",
      battery: "5000mAh",
      storage: "256GB"
    },
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: ObjectId(),
    sku: "SHIRT-001",
    name: "Cotton T-Shirt",
    description: "Comfortable cotton t-shirt",
    price: 29.99,
    category: clothingCategory._id,
    categoryName: "Clothing",
    images: [
      "https://example.com/shirt1.jpg"
    ],
    specifications: {
      material: "100% Cotton",
      sizes: ["S", "M", "L", "XL"],
      colors: ["White", "Black", "Blue"]
    },
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: ObjectId(),
    sku: "BOOK-001",
    name: "JavaScript: The Good Parts",
    description: "Essential JavaScript programming guide",
    price: 39.99,
    category: booksCategory._id,
    categoryName: "Books",
    images: [
      "https://example.com/book1.jpg"
    ],
    specifications: {
      author: "Douglas Crockford",
      pages: 176,
      publisher: "O'Reilly Media",
      isbn: "978-0596517748"
    },
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  }
]);

// Insert inventory for products
const products = db.products.find().toArray();
products.forEach(product => {
  db.inventory.insertOne({
    productId: product._id,
    sku: product.sku,
    quantity: Math.floor(Math.random() * 100) + 10, // Random quantity between 10-109
    reservedQuantity: 0,
    reorderLevel: 10,
    maxStock: 200,
    lastRestocked: new Date(),
    createdAt: new Date(),
    updatedAt: new Date()
  });
});

print("MongoDB initialization completed successfully!");
print("Created databases: ecommerce");
print("Created collections: products, categories, inventory, events, user_analytics, product_analytics, order_analytics, revenue_analytics");
print("Inserted sample data for categories, products, and inventory");
print("Created indexes for optimal performance");