import { Router } from 'express';
import { HealthController } from '@/controllers/health.controller';
import { rateLimitMiddleware } from '@/middleware/rate-limit';

export function createHealthRoutes(healthController: HealthController): Router {
  const router = Router();

  /**
   * @route GET /health
   * @desc Health check endpoint
   * @access Public
   */
  router.get(
    '/',
    rateLimitMiddleware('health-check', 100, 60), // 100 requests per minute
    healthController.healthCheck.bind(healthController)
  );

  /**
   * @route GET /health/ready
   * @desc Readiness check endpoint
   * @access Public
   */
  router.get(
    '/ready',
    rateLimitMiddleware('readiness-check', 100, 60), // 100 requests per minute
    healthController.readinessCheck.bind(healthController)
  );

  /**
   * @route GET /health/live
   * @desc Liveness check endpoint
   * @access Public
   */
  router.get(
    '/live',
    rateLimitMiddleware('liveness-check', 100, 60), // 100 requests per minute
    healthController.livenessCheck.bind(healthController)
  );

  /**
   * @route GET /health/metrics
   * @desc System metrics endpoint
   * @access Public
   */
  router.get(
    '/metrics',
    rateLimitMiddleware('metrics', 50, 60), // 50 requests per minute
    healthController.getMetrics.bind(healthController)
  );

  return router;
}