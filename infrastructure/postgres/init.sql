-- PostgreSQL initialization script for microservices
-- This script creates separate databases and users for each service

-- Create databases
CREATE DATABASE user_service_db;
CREATE DATABASE order_service_db;
CREATE DATABASE payment_service_db;

-- Create users with appropriate permissions
CREATE USER user_service_user WITH PASSWORD 'user_service_pass';
CREATE USER order_service_user WITH PASSWORD 'order_service_pass';
CREATE USER payment_service_user WITH PASSWORD 'payment_service_pass';

-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE user_service_db TO user_service_user;
GRANT ALL PRIVILEGES ON DATABASE order_service_db TO order_service_user;
GRANT ALL PRIVILEGES ON DATABASE payment_service_db TO payment_service_user;

-- Connect to each database and grant schema permissions
\c user_service_db;
GRANT ALL ON SCHEMA public TO user_service_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO user_service_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO user_service_user;

\c order_service_db;
GRANT ALL ON SCHEMA public TO order_service_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO order_service_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO order_service_user;

\c payment_service_db;
GRANT ALL ON SCHEMA public TO payment_service_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO payment_service_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO payment_service_user;

-- Create extensions that might be needed
\c user_service_db;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

\c order_service_db;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

\c payment_service_db;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Switch back to main database
\c ecommerce;