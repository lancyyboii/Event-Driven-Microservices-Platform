import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { config } from '@/config';
import { logger } from '@/utils/logger';
import { connectRedis, disconnectRedis } from '@/config/redis';
import { initializeQueues, closeQueues } from '@/queues';
import { setupMiddleware } from '@/middleware';
import { setupRoutes } from '@/routes';
import { startMetricsServer } from '@/utils/metrics';
import { NotificationService } from '@/services/NotificationService';
import { EmailService } from '@/services/EmailService';
import { SMSService } from '@/services/SMSService';
import { PushService } from '@/services/PushService';
import { TemplateService } from '@/services/TemplateService';
import { EventSubscriber } from '@/events/EventSubscriber';

class NotificationApp {
  private app: express.Application;
  private server: any;
  private notificationService!: NotificationService;
  private eventSubscriber!: EventSubscriber;

  constructor() {
    this.app = express();
    this.setupGracefulShutdown();
  }

  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Notification Service...', {
        version: process.env.npm_package_version || '1.0.0',
        environment: config.server.nodeEnv,
        port: config.server.port
      });

      // Connect to external services
      await this.connectExternalServices();

      // Initialize services
      await this.initializeServices();

      // Setup Express middleware and routes
      this.setupExpress();

      // Initialize queues
      if (config.queue.enabled) {
        await initializeQueues();
        logger.info('Queues initialized successfully');
      }

      // Start metrics server
      if (config.monitoring.metricsEnabled) {
        startMetricsServer();
        logger.info('Metrics server started');
      }

      logger.info('Notification Service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Notification Service', { error });
      throw error;
    }
  }

  private async connectExternalServices(): Promise<void> {
    // Connect to Redis
    await connectRedis();
    logger.info('Connected to Redis');
  }

  private async initializeServices(): Promise<void> {
    // Initialize template service
    const templateService = new TemplateService();
    await templateService.initialize();

    // Initialize notification providers
    const emailService = new EmailService();
    const smsService = new SMSService();
    const pushService = new PushService();

    // Initialize main notification service
    this.notificationService = new NotificationService(
      emailService,
      smsService,
      pushService,
      templateService
    );

    // Initialize event subscriber
    this.eventSubscriber = new EventSubscriber(this.notificationService);
    await this.eventSubscriber.initialize();

    logger.info('Services initialized successfully');
  }

  private setupExpress(): void {
    // Setup middleware
    setupMiddleware(this.app);

    // Setup routes
    setupRoutes(this.app, this.notificationService);

    logger.info('Express middleware and routes configured');
  }

  async start(): Promise<void> {
    try {
      this.server = createServer(this.app);

      this.server.listen(config.server.port, () => {
        logger.info('Notification Service started successfully', {
          port: config.server.port,
          environment: config.server.nodeEnv,
          processId: process.pid
        });
      });

      // Handle server errors
      this.server.on('error', (error: any) => {
        if (error.syscall !== 'listen') {
          throw error;
        }

        const bind = typeof config.server.port === 'string'
          ? 'Pipe ' + config.server.port
          : 'Port ' + config.server.port;

        switch (error.code) {
          case 'EACCES':
            logger.error(`${bind} requires elevated privileges`);
            process.exit(1);
            break;
          case 'EADDRINUSE':
            logger.error(`${bind} is already in use`);
            process.exit(1);
            break;
          default:
            throw error;
        }
      });

    } catch (error) {
      logger.error('Failed to start Notification Service', { error });
      throw error;
    }
  }

  private setupGracefulShutdown(): void {
    const gracefulShutdown = async (signal: string) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`);

      try {
        // Stop accepting new connections
        if (this.server) {
          this.server.close(() => {
            logger.info('HTTP server closed');
          });
        }

        // Close event subscriber
        if (this.eventSubscriber) {
          await this.eventSubscriber.close();
          logger.info('Event subscriber closed');
        }

        // Close queues
        if (config.queue.enabled) {
          await closeQueues();
          logger.info('Queues closed');
        }

        // Disconnect from external services
        await disconnectNATS();
        logger.info('Disconnected from NATS');

        await disconnectRedis();
        logger.info('Disconnected from Redis');

        logger.info('Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error('Error during graceful shutdown', { error });
        process.exit(1);
      }
    };

    // Handle different termination signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGUSR2', () => gracefulShutdown('SIGUSR2')); // Nodemon restart

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', { error });
      gracefulShutdown('uncaughtException');
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection', { reason, promise });
      gracefulShutdown('unhandledRejection');
    });
  }
}

// Start the application
async function main(): Promise<void> {
  const app = new NotificationApp();
  
  try {
    await app.initialize();
    await app.start();
  } catch (error) {
    logger.error('Failed to start application', { error });
    process.exit(1);
  }
}

// Only run if this file is executed directly
if (require.main === module) {
  main().catch((error) => {
    console.error('Fatal error starting application:', error);
    process.exit(1);
  });
}

export { NotificationApp };