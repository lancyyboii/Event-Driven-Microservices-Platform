import { Request, Response } from 'express';
import { logger } from '@/utils/logger';
import { 
  HealthCheckResponse,
  ApiResponse
} from '@/types';
import { QueueManager } from '@/queues';

export class HealthController {
  private queueManager: QueueManager;
  private startTime: Date;

  constructor(queueManager: QueueManager) {
    this.queueManager = queueManager;
    this.startTime = new Date();
  }

  async healthCheck(req: Request, res: Response): Promise<void> {
    try {
      const health: HealthCheckResponse = {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: Math.floor((Date.now() - this.startTime.getTime()) / 1000),
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        services: {
          database: await this.checkDatabaseHealth(),
          redis: await this.checkRedisHealth(),
          queues: await this.checkQueuesHealth(),
          email: await this.checkEmailServiceHealth(),
          sms: await this.checkSmsServiceHealth(),
          push: await this.checkPushServiceHealth()
        },
        metrics: {
          memory: this.getMemoryUsage(),
          cpu: process.cpuUsage(),
          eventLoop: this.getEventLoopLag()
        }
      };

      // Determine overall health status
      const serviceStatuses = Object.values(health.services);
      if (serviceStatuses.some(service => service.status === 'unhealthy')) {
        health.status = 'unhealthy';
        res.status(503);
      } else if (serviceStatuses.some(service => service.status === 'degraded')) {
        health.status = 'degraded';
        res.status(200);
      } else {
        health.status = 'healthy';
        res.status(200);
      }

      const response: ApiResponse<HealthCheckResponse> = {
        success: health.status !== 'unhealthy',
        data: health,
        message: `Service is ${health.status}`
      };

      res.json(response);

    } catch (error) {
      logger.error('Health check failed', { error });

      const health: HealthCheckResponse = {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        uptime: Math.floor((Date.now() - this.startTime.getTime()) / 1000),
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        services: {},
        metrics: {
          memory: this.getMemoryUsage(),
          cpu: process.cpuUsage(),
          eventLoop: this.getEventLoopLag()
        },
        error: error.message
      };

      const response: ApiResponse<HealthCheckResponse> = {
        success: false,
        data: health,
        message: 'Health check failed'
      };

      res.status(503).json(response);
    }
  }

  async readinessCheck(req: Request, res: Response): Promise<void> {
    try {
      logger.info('Performing readiness check');

      // Check critical dependencies
      const checks = await Promise.allSettled([
        this.checkDatabaseHealth(),
        this.checkRedisHealth(),
        this.checkQueuesHealth()
      ]);

      const isReady = checks.every(check => 
        check.status === 'fulfilled' && 
        check.value.status === 'healthy'
      );

      if (isReady) {
        const response: ApiResponse<any> = {
          success: true,
          data: { ready: true },
          message: 'Service is ready'
        };
        res.status(200).json(response);
      } else {
        const response: ApiResponse<any> = {
          success: false,
          data: { ready: false },
          message: 'Service is not ready'
        };
        res.status(503).json(response);
      }

    } catch (error) {
      logger.error('Readiness check failed', { error });

      const response: ApiResponse<any> = {
        success: false,
        data: { ready: false },
        message: 'Readiness check failed'
      };

      res.status(503).json(response);
    }
  }

  async livenessCheck(req: Request, res: Response): Promise<void> {
    try {
      // Simple liveness check - just verify the service is responding
      const response: ApiResponse<any> = {
        success: true,
        data: { 
          alive: true,
          timestamp: new Date().toISOString(),
          uptime: Math.floor((Date.now() - this.startTime.getTime()) / 1000)
        },
        message: 'Service is alive'
      };

      res.status(200).json(response);

    } catch (error) {
      logger.error('Liveness check failed', { error });

      const response: ApiResponse<any> = {
        success: false,
        data: { alive: false },
        message: 'Liveness check failed'
      };

      res.status(503).json(response);
    }
  }

  async getMetrics(req: Request, res: Response): Promise<void> {
    try {
      logger.info('Getting service metrics');

      const metrics = {
        timestamp: new Date().toISOString(),
        uptime: Math.floor((Date.now() - this.startTime.getTime()) / 1000),
        memory: this.getMemoryUsage(),
        cpu: process.cpuUsage(),
        eventLoop: this.getEventLoopLag(),
        queues: await this.getQueueMetrics(),
        notifications: await this.getNotificationMetrics()
      };

      const response: ApiResponse<any> = {
        success: true,
        data: metrics,
        message: 'Metrics retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get metrics', { error });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve metrics'
      };

      res.status(500).json(response);
    }
  }

  private async checkDatabaseHealth(): Promise<any> {
    try {
      // This would typically check database connectivity
      // For now, we'll simulate a health check
      return {
        status: 'healthy',
        responseTime: Math.random() * 50,
        lastCheck: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  private async checkRedisHealth(): Promise<any> {
    try {
      // This would typically check Redis connectivity
      // For now, we'll simulate a health check
      return {
        status: 'healthy',
        responseTime: Math.random() * 20,
        lastCheck: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  private async checkQueuesHealth(): Promise<any> {
    try {
      const queueStats = await this.queueManager.getQueueStats();
      
      // Check if queues are responsive and not overwhelmed
      const totalWaiting = Object.values(queueStats).reduce((sum, stats) => sum + stats.waiting, 0);
      const totalActive = Object.values(queueStats).reduce((sum, stats) => sum + stats.active, 0);
      
      let status = 'healthy';
      if (totalWaiting > 1000) {
        status = 'degraded';
      }
      if (totalWaiting > 5000 || totalActive > 100) {
        status = 'unhealthy';
      }

      return {
        status,
        stats: queueStats,
        totalWaiting,
        totalActive,
        lastCheck: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  private async checkEmailServiceHealth(): Promise<any> {
    try {
      // This would typically check email service connectivity
      // For now, we'll simulate a health check
      return {
        status: 'healthy',
        provider: process.env.EMAIL_PROVIDER || 'smtp',
        lastCheck: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  private async checkSmsServiceHealth(): Promise<any> {
    try {
      // This would typically check SMS service connectivity
      // For now, we'll simulate a health check
      return {
        status: 'healthy',
        provider: 'twilio',
        lastCheck: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  private async checkPushServiceHealth(): Promise<any> {
    try {
      // This would typically check push service connectivity
      // For now, we'll simulate a health check
      return {
        status: 'healthy',
        providers: ['fcm', 'apns'],
        lastCheck: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  private getMemoryUsage(): any {
    const usage = process.memoryUsage();
    return {
      rss: Math.round(usage.rss / 1024 / 1024), // MB
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024), // MB
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024), // MB
      external: Math.round(usage.external / 1024 / 1024), // MB
      arrayBuffers: Math.round(usage.arrayBuffers / 1024 / 1024) // MB
    };
  }

  private getEventLoopLag(): number {
    // This is a simplified event loop lag measurement
    // In a real implementation, you might use a library like @nodejs/clinic
    const start = process.hrtime.bigint();
    setImmediate(() => {
      const lag = Number(process.hrtime.bigint() - start) / 1000000; // Convert to milliseconds
      return lag;
    });
    return 0; // Placeholder
  }

  private async getQueueMetrics(): Promise<any> {
    try {
      const queueStats = await this.queueManager.getQueueStats();
      return queueStats;
    } catch (error) {
      logger.error('Failed to get queue metrics', { error });
      return {};
    }
  }

  private async getNotificationMetrics(): Promise<any> {
    try {
      // This would typically get notification statistics from the database
      // For now, we'll return placeholder data
      return {
        totalSent: 0,
        totalFailed: 0,
        totalPending: 0,
        byType: {
          email: { sent: 0, failed: 0, pending: 0 },
          sms: { sent: 0, failed: 0, pending: 0 },
          push: { sent: 0, failed: 0, pending: 0 },
          inApp: { sent: 0, failed: 0, pending: 0 }
        },
        lastHour: {
          sent: 0,
          failed: 0
        }
      };
    } catch (error) {
      logger.error('Failed to get notification metrics', { error });
      return {};
    }
  }
}