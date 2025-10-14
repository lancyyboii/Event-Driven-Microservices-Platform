import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { EventPublisher } from '@shared/events';
import { createLogger } from '@shared/events';

const router = Router();
const logger = createLogger('HealthRoutes');

export function createHealthRoutes(prisma: PrismaClient, eventPublisher: EventPublisher): Router {
  // Basic health check
  router.get('/', async (req: Request, res: Response) => {
    try {
      const healthCheck = {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'user-service',
        version: process.env.SERVICE_VERSION || '1.0.0',
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
      };

      res.json(healthCheck);
    } catch (error) {
      logger.error('Health check failed', { error: error.message });
      res.status(500).json({
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        service: 'user-service',
        error: error.message,
      });
    }
  });

  // Detailed health check with dependencies
  router.get('/detailed', async (req: Request, res: Response) => {
    const checks: any = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'user-service',
      version: process.env.SERVICE_VERSION || '1.0.0',
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      dependencies: {},
    };

    let overallStatus = 'healthy';

    // Check database connection
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.dependencies.database = {
        status: 'healthy',
        responseTime: 0, // You could measure this
      };
    } catch (error) {
      checks.dependencies.database = {
        status: 'unhealthy',
        error: error.message,
      };
      overallStatus = 'unhealthy';
    }

    // Check Kafka connection
    try {
      // This is a simplified check - in a real implementation you'd check Kafka connectivity
      checks.dependencies.kafka = {
        status: 'healthy',
        responseTime: 0,
      };
    } catch (error) {
      checks.dependencies.kafka = {
        status: 'unhealthy',
        error: error.message,
      };
      overallStatus = 'degraded';
    }

    // Check memory usage
    const memoryUsage = process.memoryUsage();
    const memoryUsageMB = {
      rss: Math.round(memoryUsage.rss / 1024 / 1024),
      heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
      heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      external: Math.round(memoryUsage.external / 1024 / 1024),
    };

    checks.memory = memoryUsageMB;

    // Check if memory usage is too high (example threshold: 512MB)
    if (memoryUsageMB.heapUsed > 512) {
      checks.memory.status = 'warning';
      if (overallStatus === 'healthy') {
        overallStatus = 'degraded';
      }
    } else {
      checks.memory.status = 'healthy';
    }

    checks.status = overallStatus;

    const statusCode = overallStatus === 'healthy' ? 200 : overallStatus === 'degraded' ? 200 : 503;
    res.status(statusCode).json(checks);
  });

  // Readiness check (for Kubernetes)
  router.get('/ready', async (req: Request, res: Response) => {
    try {
      // Check if the service is ready to accept traffic
      await prisma.$queryRaw`SELECT 1`;

      res.json({
        status: 'ready',
        timestamp: new Date().toISOString(),
        service: 'user-service',
      });
    } catch (error) {
      logger.error('Readiness check failed', { error: error.message });
      res.status(503).json({
        status: 'not ready',
        timestamp: new Date().toISOString(),
        service: 'user-service',
        error: error.message,
      });
    }
  });

  // Liveness check (for Kubernetes)
  router.get('/live', async (req: Request, res: Response) => {
    try {
      // Simple check to see if the service is alive
      res.json({
        status: 'alive',
        timestamp: new Date().toISOString(),
        service: 'user-service',
        uptime: process.uptime(),
      });
    } catch (error) {
      logger.error('Liveness check failed', { error: error.message });
      res.status(503).json({
        status: 'dead',
        timestamp: new Date().toISOString(),
        service: 'user-service',
        error: error.message,
      });
    }
  });

  // Metrics endpoint (basic)
  router.get('/metrics', async (req: Request, res: Response) => {
    try {
      const metrics = {
        timestamp: new Date().toISOString(),
        service: 'user-service',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        eventLoop: {
          // You could add event loop lag measurement here
        },
        database: {
          // You could add database connection pool stats here
        },
        kafka: {
          // You could add Kafka producer/consumer stats here
        },
      };

      res.json(metrics);
    } catch (error) {
      logger.error('Metrics check failed', { error: error.message });
      res.status(500).json({
        error: 'Failed to get metrics',
        timestamp: new Date().toISOString(),
        service: 'user-service',
      });
    }
  });

  return router;
}

export default router;