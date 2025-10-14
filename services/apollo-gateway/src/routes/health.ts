import { Router, Request, Response } from 'express';
import { config } from '../config';
import logger from '../utils/logger';
import { getMetrics } from '../utils/metrics';
import { checkSubgraphHealth, getSubgraphSchemas } from '../gateway/subgraphs';
import { AuthenticatedRequest } from '../types';

const router = Router();

// Basic health check
router.get('/health', async (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      version: process.env['npm_package_version'] || '1.0.0',
      environment: config.env,
      uptime: process.uptime(),
      correlationId,
    };

    logger.debug('Health check requested', { correlationId });
    
    res.status(200).json(health);
  } catch (error) {
    logger.error('Health check failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      error: error instanceof Error ? error.message : 'Unknown error',
      correlationId,
    });
  }
});

// Detailed health check including subgraphs
router.get('/health/detailed', async (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  try {
    const startTime = Date.now();
    
    // Check subgraph health
    const subgraphHealth = await checkSubgraphHealth();
    
    const health = {
      status: subgraphHealth.healthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      version: process.env['npm_package_version'] || '1.0.0',
      environment: config.env,
      uptime: process.uptime(),
      correlationId,
      checkDuration: Date.now() - startTime,
      subgraphs: subgraphHealth.subgraphs,
      summary: {
        totalSubgraphs: subgraphHealth.subgraphs.length,
        healthySubgraphs: subgraphHealth.subgraphs.filter(s => s.healthy).length,
        unhealthySubgraphs: subgraphHealth.subgraphs.filter(s => !s.healthy).length,
      },
      system: {
        memory: {
          used: process.memoryUsage().heapUsed,
          total: process.memoryUsage().heapTotal,
          external: process.memoryUsage().external,
          rss: process.memoryUsage().rss,
        },
        cpu: {
          usage: process.cpuUsage(),
        },
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
      },
    };

    logger.info('Detailed health check completed', {
      correlationId,
      status: health.status,
      checkDuration: health.checkDuration,
      healthySubgraphs: health.summary.healthySubgraphs,
      totalSubgraphs: health.summary.totalSubgraphs,
    });

    const statusCode = health.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    logger.error('Detailed health check failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      error: error instanceof Error ? error.message : 'Unknown error',
      correlationId,
    });
  }
});

// Readiness check (for Kubernetes)
router.get('/ready', async (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  try {
    // Check if gateway is ready to serve traffic
    const subgraphHealth = await checkSubgraphHealth();
    const criticalSubgraphsHealthy = subgraphHealth.subgraphs
      .filter(s => ['user-service', 'order-service'].includes(s.name))
      .every(s => s.healthy);

    const ready = criticalSubgraphsHealthy;

    const readiness = {
      ready,
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      correlationId,
      checks: {
        criticalSubgraphs: criticalSubgraphsHealthy,
        allSubgraphs: subgraphHealth.healthy,
      },
      subgraphs: subgraphHealth.subgraphs,
    };

    logger.debug('Readiness check completed', {
      correlationId,
      ready,
      criticalSubgraphsHealthy,
    });

    const statusCode = ready ? 200 : 503;
    res.status(statusCode).json(readiness);
  } catch (error) {
    logger.error('Readiness check failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    res.status(503).json({
      ready: false,
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      error: error instanceof Error ? error.message : 'Unknown error',
      correlationId,
    });
  }
});

// Liveness check (for Kubernetes)
router.get('/live', (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  // Simple liveness check - if the process is running, it's alive
  const liveness = {
    alive: true,
    timestamp: new Date().toISOString(),
    service: 'apollo-gateway',
    uptime: process.uptime(),
    correlationId,
  };

  logger.debug('Liveness check requested', { correlationId });
  
  res.status(200).json(liveness);
});

// Metrics endpoint (Prometheus format)
router.get('/metrics', async (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  try {
    const metrics = await getMetrics();
    
    logger.debug('Metrics requested', { correlationId });
    
    res.set('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(metrics);
  } catch (error) {
    logger.error('Metrics collection failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    res.status(500).json({
      error: 'Failed to collect metrics',
      correlationId,
    });
  }
});

// Schema information endpoint
router.get('/schemas', async (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  try {
    const schemas = await getSubgraphSchemas();
    
    const response = {
      timestamp: new Date().toISOString(),
      service: 'apollo-gateway',
      correlationId,
      schemas: schemas.map(schema => ({
        name: schema.name,
        url: schema.url,
        hasSchema: !!schema.schema,
        error: schema.error,
        schemaLength: schema.schema?.length,
      })),
      summary: {
        totalSubgraphs: schemas.length,
        schemasAvailable: schemas.filter(s => s.schema).length,
        schemasWithErrors: schemas.filter(s => s.error).length,
      },
    };

    logger.info('Schema information requested', {
      correlationId,
      totalSubgraphs: response.summary.totalSubgraphs,
      schemasAvailable: response.summary.schemasAvailable,
      schemasWithErrors: response.summary.schemasWithErrors,
    });

    res.status(200).json(response);
  } catch (error) {
    logger.error('Schema information collection failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    res.status(500).json({
      error: 'Failed to collect schema information',
      correlationId,
    });
  }
});

// Gateway information endpoint
router.get('/info', (req: Request, res: Response) => {
  const correlationId = (req as AuthenticatedRequest).correlationId;
  
  const info = {
    service: 'apollo-gateway',
    version: process.env['npm_package_version'] || '1.0.0',
    environment: config.env,
    timestamp: new Date().toISOString(),
    correlationId,
    configuration: {
      port: config.port,
      graphqlPath: config.graphql.path,
      introspection: config.graphql.introspection,
      playground: config.graphql.playground,
      maxDepth: config.graphql.maxDepth,
      pollInterval: config.gateway.pollIntervalMs,
    },
    subgraphs: config.services,
    features: {
      authentication: true,
      authorization: true,
      rateLimit: true,
      metrics: true,
      logging: true,
      tracing: true,
      caching: false, // TODO: Implement caching
    },
  };

  logger.debug('Gateway information requested', { correlationId });
  
  res.status(200).json(info);
});

export default router;