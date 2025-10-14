import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { PrismaClient } from '@prisma/client';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { buildSubgraphSchema } from '@apollo/subgraph';
import { json } from 'body-parser';

// Import shared utilities
import {
  createLogger,
  initializeTracing,
  KafkaEventPublisher,
  createEventMetadata,
} from '@shared/events';

// Import local modules
import { typeDefs } from './graphql/schema';
import { resolvers } from './graphql/resolvers';
import { authRoutes } from './routes/auth';
import { userRoutes } from './routes/users';
import { healthRoutes } from './routes/health';
import { authMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { tracingMiddleware } from './middleware/tracing';
import { metricsMiddleware } from './middleware/metrics';
import { UserService } from './services/UserService';
import { AuthService } from './services/AuthService';
import { EventStoreService } from './services/EventStoreService';

// Initialize logger and tracing
const logger = createLogger('user-service');
const tracer = initializeTracing({
  serviceName: 'user-service',
  jaegerEndpoint: process.env.JAEGER_ENDPOINT,
});

// Initialize database
const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});

// Initialize event publisher
const eventPublisher = new KafkaEventPublisher({
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  clientId: 'user-service',
  schemaRegistryUrl: process.env.SCHEMA_REGISTRY_URL || 'http://localhost:8081',
});

// Initialize services
const eventStoreService = new EventStoreService(prisma);
const userService = new UserService(prisma, eventPublisher, eventStoreService);
const authService = new AuthService(prisma, userService);

// Create Express app
const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS configuration
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-ID', 'X-Trace-ID'],
}));

// Compression
app.use(compression());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Request parsing
app.use(json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Custom middleware
app.use(tracingMiddleware(tracer));
app.use(requestLogger(logger));
app.use(metricsMiddleware());

// Health check routes (no auth required)
app.use('/health', healthRoutes);

// API routes
app.use('/api/auth', authRoutes(authService));
app.use('/api/users', authMiddleware, userRoutes(userService));

// GraphQL setup
async function createApolloServer() {
  const server = new ApolloServer({
    schema: buildSubgraphSchema({
      typeDefs,
      resolvers: resolvers(userService, authService),
    }),
    formatError: (error) => {
      logger.error('GraphQL Error:', error);
      return {
        message: error.message,
        code: error.extensions?.code,
        path: error.path,
      };
    },
    plugins: [
      {
        requestDidStart() {
          return {
            didResolveOperation(requestContext) {
              logger.info('GraphQL Operation:', {
                operationName: requestContext.request.operationName,
                query: requestContext.request.query,
              });
            },
            didEncounterErrors(requestContext) {
              logger.error('GraphQL Errors:', requestContext.errors);
            },
          };
        },
      },
    ],
  });

  await server.start();
  return server;
}

// Error handling middleware (must be last)
app.use(errorHandler(logger));

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  await shutdown();
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  await shutdown();
});

async function shutdown() {
  try {
    await eventPublisher.disconnect();
    await prisma.$disconnect();
    logger.info('Application shut down successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
}

// Application startup
export async function startServer() {
  try {
    // Connect to database
    await prisma.$connect();
    logger.info('Connected to database');

    // Connect to Kafka
    await eventPublisher.connect();
    logger.info('Connected to Kafka');

    // Setup GraphQL server
    const apolloServer = await createApolloServer();
    app.use('/graphql', 
      cors<cors.CorsRequest>(),
      json(),
      expressMiddleware(apolloServer, {
        context: async ({ req }) => ({
          user: req.user,
          correlationId: req.headers['x-correlation-id'],
          traceId: req.headers['x-trace-id'],
          userService,
          authService,
        }),
      })
    );

    const port = process.env.PORT || 3001;
    const server = app.listen(port, () => {
      logger.info(`User Service running on port ${port}`);
      logger.info(`GraphQL endpoint: http://localhost:${port}/graphql`);
    });

    return server;
  } catch (error) {
    logger.error('Failed to start server:', error);
    throw error;
  }
}

export { app, prisma, userService, authService, eventPublisher };

// Start server if this file is run directly
if (require.main === module) {
  startServer().catch((error) => {
    logger.error('Failed to start application:', error);
    process.exit(1);
  });
}