import express from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloGateway } from '@apollo/gateway';
import { json } from 'body-parser';
import { config } from './config';
import logger from './utils/logger';
import { updateMemoryMetrics, updateCpuMetrics } from './utils/metrics';
import { 
  correlationMiddleware,
  rateLimiter,
  speedLimiter,
  securityHeaders,
  compressionMiddleware,
  requestLogger,
  errorHandler,
  corsOptions,
  requestSizeLimit,
  requestTimeout,
} from './middleware';
import { gatewayConfig } from './gateway/subgraphs';
import { buildContext, contextPlugin, GraphQLContext } from './gateway/context';
import { getPluginsForEnvironment } from './gateway/plugins';
import { healthRoutes } from './routes';

export class ApolloGatewayServer {
  private app: express.Application;
  private server: ApolloServer<GraphQLContext> | null = null;
  private gateway: ApolloGateway | null = null;
  private httpServer: any = null;

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware(): void {
    // Trust proxy for accurate IP addresses
    this.app.set('trust proxy', true);

    // Security middleware
    this.app.use(securityHeaders);
    this.app.use(compressionMiddleware);

    // Request processing middleware
    this.app.use(correlationMiddleware);
    this.app.use(requestTimeout(30000)); // 30 seconds default timeout
    this.app.use(requestSizeLimit('10mb')); // 10MB default max request size

    // Rate limiting
    this.app.use(rateLimiter);
    this.app.use(speedLimiter);

    // Logging
    this.app.use(requestLogger);

    // CORS
    this.app.use(cors(corsOptions));

    // Body parsing
    this.app.use(json({ limit: '10mb' }));
  }

  private setupRoutes(): void {
    // Health check routes
    this.app.use('/', healthRoutes);

    // Root endpoint
    this.app.get('/', (req, res) => {
      res.json({
        service: 'apollo-gateway',
        version: process.env['npm_package_version'] || '1.0.0',
        environment: config.env,
        graphql: `${req.protocol}://${req.get('host')}${config.graphql.path}`,
        health: `${req.protocol}://${req.get('host')}/health`,
        metrics: `${req.protocol}://${req.get('host')}/metrics`,
      });
    });

    // Error handling
    this.app.use(errorHandler);
  }

  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Apollo Gateway...', {
        environment: config.env,
        port: config.port,
        graphqlPath: config.graphql.path,
      });

      // Create Apollo Gateway
      this.gateway = new ApolloGateway(gatewayConfig);

      // Create Apollo Server
      this.server = new ApolloServer({
        gateway: this.gateway,
        plugins: [
          contextPlugin,
          ...getPluginsForEnvironment(config.env),
        ],
        introspection: config.graphql.introspection,
        includeStacktraceInErrorResponses: config.env === 'development',
        formatError: (formattedError, error) => {
          logger.error('GraphQL Error', {
            message: formattedError.message,
            code: formattedError.extensions?.['code'],
            path: formattedError.path,
            locations: formattedError.locations,
            stack: config.env === 'development' && error instanceof Error ? error.stack : undefined,
          });

          return {
            ...formattedError,
            extensions: {
              ...formattedError.extensions,
              timestamp: new Date().toISOString(),
            },
          };
        },
      });

      // Start the server
      if (this.server) {
        await this.server.start();
      }

      // Apply GraphQL middleware
      if (this.server) {
        this.app.use(
          config.graphql.path,
          expressMiddleware(this.server, {
            context: buildContext,
          })
        );
      }

      logger.info('Apollo Gateway initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Apollo Gateway', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  async start(): Promise<void> {
    try {
      await this.initialize();

      // Start HTTP server
      this.httpServer = this.app.listen(config.port, () => {
        logger.info('Apollo Gateway started', {
          port: config.port,
          environment: config.env,
          graphqlEndpoint: `http://localhost:${config.port}${config.graphql.path}`,
          healthEndpoint: `http://localhost:${config.port}/health`,
          metricsEndpoint: `http://localhost:${config.port}/metrics`,
        });
      });

      // Start metrics collection
      this.startMetricsCollection();

      // Setup graceful shutdown
      this.setupGracefulShutdown();

    } catch (error) {
      logger.error('Failed to start Apollo Gateway', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  private startMetricsCollection(): void {
    // Update system metrics every 30 seconds
    setInterval(() => {
      updateMemoryMetrics();
      updateCpuMetrics();
    }, 30000);

    logger.info('Metrics collection started');
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, starting graceful shutdown...`);

      try {
        // Stop accepting new connections
        if (this.httpServer) {
          this.httpServer.close(() => {
            logger.info('HTTP server closed');
          });
        }

        // Stop Apollo Server
        if (this.server) {
          await this.server.stop();
          logger.info('Apollo Server stopped');
        }

        // Stop Apollo Gateway
        if (this.gateway) {
          await this.gateway.stop();
          logger.info('Apollo Gateway stopped');
        }

        logger.info('Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error('Error during graceful shutdown', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        process.exit(1);
      }
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception', {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled promise rejection', {
        reason: reason instanceof Error ? reason.message : String(reason),
        stack: reason instanceof Error ? reason.stack : undefined,
        promise: String(promise),
      });
      process.exit(1);
    });
  }

  async stop(): Promise<void> {
    logger.info('Stopping Apollo Gateway...');

    try {
      if (this.httpServer) {
        this.httpServer.close();
      }

      if (this.server) {
        await this.server.stop();
      }

      if (this.gateway) {
        await this.gateway.stop();
      }

      logger.info('Apollo Gateway stopped successfully');
    } catch (error) {
      logger.error('Error stopping Apollo Gateway', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  getApp(): express.Application {
    return this.app;
  }

  getServer(): ApolloServer<GraphQLContext> | null {
    return this.server;
  }

  getGateway(): ApolloGateway | null {
    return this.gateway;
  }
}

// Create and export server instance
export const gatewayServer = new ApolloGatewayServer();

// Start server if this file is run directly
if (require.main === module) {
  gatewayServer.start().catch((error) => {
    logger.error('Failed to start server', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  });
}