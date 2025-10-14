import Redis from 'ioredis';
import { logger } from './logger';
import { RateLimitError } from '@/types';

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (identifier: string) => string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  message?: string;
  headers?: boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
  totalHits: number;
}

export class RateLimiter {
  private redis: Redis;
  private config: RateLimitConfig;
  private keyPrefix: string;

  constructor(redis: Redis, config: RateLimitConfig, keyPrefix = 'rate_limit') {
    this.redis = redis;
    this.config = config;
    this.keyPrefix = keyPrefix;
  }

  async checkLimit(identifier: string): Promise<RateLimitResult> {
    const key = this.generateKey(identifier);
    const window = Math.floor(Date.now() / this.config.windowMs);
    const windowKey = `${key}:${window}`;

    try {
      const pipeline = this.redis.pipeline();
      pipeline.incr(windowKey);
      pipeline.expire(windowKey, Math.ceil(this.config.windowMs / 1000));
      
      const results = await pipeline.exec();
      const hits = results?.[0]?.[1] as number || 0;

      const remaining = Math.max(0, this.config.maxRequests - hits);
      const resetTime = (window + 1) * this.config.windowMs;

      return {
        allowed: hits <= this.config.maxRequests,
        remaining,
        resetTime,
        totalHits: hits
      };
    } catch (error) {
      logger.error('Rate limiter error', { error, identifier, key });
      // Fail open - allow request if Redis is down
      return {
        allowed: true,
        remaining: this.config.maxRequests,
        resetTime: Date.now() + this.config.windowMs,
        totalHits: 0
      };
    }
  }

  async resetLimit(identifier: string): Promise<void> {
    const key = this.generateKey(identifier);
    const pattern = `${key}:*`;
    
    try {
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } catch (error) {
      logger.error('Failed to reset rate limit', { error, identifier });
    }
  }

  private generateKey(identifier: string): string {
    if (this.config.keyGenerator) {
      return this.config.keyGenerator(identifier);
    }
    return `${this.keyPrefix}:${identifier}`;
  }

  middleware() {
    return async (req: any, res: any, next: any) => {
      const identifier = this.getIdentifier(req);
      const result = await this.checkLimit(identifier);

      if (this.config.headers) {
        res.set({
          'X-RateLimit-Limit': this.config.maxRequests.toString(),
          'X-RateLimit-Remaining': result.remaining.toString(),
          'X-RateLimit-Reset': new Date(result.resetTime).toISOString()
        });
      }

      if (!result.allowed) {
        const error = new RateLimitError(
          this.config.message || 'Too many requests',
          result.resetTime
        );
        return res.status(429).json({
          success: false,
          error: error.message,
          retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000)
        });
      }

      next();
    };
  }

  private getIdentifier(req: any): string {
    return req.user?.id || req.ip || 'anonymous';
  }
}

// Notification-specific rate limiters
export class NotificationRateLimiter {
  private redis: Redis;
  private userLimiter: RateLimiter;
  private ipLimiter: RateLimiter;
  private globalLimiter: RateLimiter;

  constructor(redis: Redis, config: any) {
    this.redis = redis;

    // User-based rate limiting
    this.userLimiter = new RateLimiter(redis, {
      windowMs: config.user.windowMs || 60000, // 1 minute
      maxRequests: config.user.maxRequests || 100,
      keyGenerator: (id) => `user_notifications:${id}`
    });

    // IP-based rate limiting
    this.ipLimiter = new RateLimiter(redis, {
      windowMs: config.ip.windowMs || 60000, // 1 minute
      maxRequests: config.ip.maxRequests || 50,
      keyGenerator: (ip) => `ip_notifications:${ip}`
    });

    // Global rate limiting
    this.globalLimiter = new RateLimiter(redis, {
      windowMs: config.global.windowMs || 1000, // 1 second
      maxRequests: config.global.maxRequests || 1000,
      keyGenerator: () => 'global_notifications'
    });
  }

  async checkNotificationLimits(userId?: string, ip?: string): Promise<{
    allowed: boolean;
    reason?: string;
    retryAfter?: number;
  }> {
    // Check global limit first
    const globalResult = await this.globalLimiter.checkLimit('global');
    if (!globalResult.allowed) {
      return {
        allowed: false,
        reason: 'Global rate limit exceeded',
        retryAfter: Math.ceil((globalResult.resetTime - Date.now()) / 1000)
      };
    }

    // Check user limit if userId is provided
    if (userId) {
      const userResult = await this.userLimiter.checkLimit(userId);
      if (!userResult.allowed) {
        return {
          allowed: false,
          reason: 'User rate limit exceeded',
          retryAfter: Math.ceil((userResult.resetTime - Date.now()) / 1000)
        };
      }
    }

    // Check IP limit if ip is provided
    if (ip) {
      const ipResult = await this.ipLimiter.checkLimit(ip);
      if (!ipResult.allowed) {
        return {
          allowed: false,
          reason: 'IP rate limit exceeded',
          retryAfter: Math.ceil((ipResult.resetTime - Date.now()) / 1000)
        };
      }
    }

    return { allowed: true };
  }

  middleware() {
    return async (req: any, res: any, next: any) => {
      const userId = req.user?.id;
      const ip = req.ip;

      const result = await this.checkNotificationLimits(userId, ip);

      if (!result.allowed) {
        return res.status(429).json({
          success: false,
          error: result.reason,
          retryAfter: result.retryAfter
        });
      }

      next();
    };
  }
}

// Channel-specific rate limiters
export class ChannelRateLimiter {
  private redis: Redis;
  private emailLimiter: RateLimiter;
  private smsLimiter: RateLimiter;
  private pushLimiter: RateLimiter;

  constructor(redis: Redis, config: any) {
    this.redis = redis;

    // Email rate limiting (more restrictive)
    this.emailLimiter = new RateLimiter(redis, {
      windowMs: config.email.windowMs || 3600000, // 1 hour
      maxRequests: config.email.maxRequests || 50,
      keyGenerator: (id) => `email_notifications:${id}`
    });

    // SMS rate limiting (most restrictive)
    this.smsLimiter = new RateLimiter(redis, {
      windowMs: config.sms.windowMs || 3600000, // 1 hour
      maxRequests: config.sms.maxRequests || 10,
      keyGenerator: (id) => `sms_notifications:${id}`
    });

    // Push notification rate limiting (least restrictive)
    this.pushLimiter = new RateLimiter(redis, {
      windowMs: config.push.windowMs || 300000, // 5 minutes
      maxRequests: config.push.maxRequests || 100,
      keyGenerator: (id) => `push_notifications:${id}`
    });
  }

  async checkChannelLimit(channel: string, identifier: string): Promise<RateLimitResult> {
    switch (channel.toLowerCase()) {
      case 'email':
        return this.emailLimiter.checkLimit(identifier);
      case 'sms':
        return this.smsLimiter.checkLimit(identifier);
      case 'push':
        return this.pushLimiter.checkLimit(identifier);
      default:
        throw new Error(`Unknown channel: ${channel}`);
    }
  }

  async resetChannelLimit(channel: string, identifier: string): Promise<void> {
    switch (channel.toLowerCase()) {
      case 'email':
        return this.emailLimiter.resetLimit(identifier);
      case 'sms':
        return this.smsLimiter.resetLimit(identifier);
      case 'push':
        return this.pushLimiter.resetLimit(identifier);
      default:
        throw new Error(`Unknown channel: ${channel}`);
    }
  }
}

// Adaptive rate limiter that adjusts based on system load
export class AdaptiveRateLimiter {
  private redis: Redis;
  private baseLimiter: RateLimiter;
  private loadThresholds: { cpu: number; memory: number; queue: number };
  private adjustmentFactors: { low: number; medium: number; high: number };

  constructor(redis: Redis, config: any) {
    this.redis = redis;
    this.baseLimiter = new RateLimiter(redis, config.base);
    this.loadThresholds = config.thresholds || {
      cpu: 70,
      memory: 80,
      queue: 1000
    };
    this.adjustmentFactors = config.adjustments || {
      low: 1.0,
      medium: 0.7,
      high: 0.4
    };
  }

  async checkAdaptiveLimit(identifier: string, systemMetrics: {
    cpuUsage: number;
    memoryUsage: number;
    queueSize: number;
  }): Promise<RateLimitResult> {
    const loadLevel = this.calculateLoadLevel(systemMetrics);
    const adjustmentFactor = this.getAdjustmentFactor(loadLevel);
    
    // Adjust the rate limit based on system load
    const adjustedConfig = {
      ...this.baseLimiter['config'],
      maxRequests: Math.floor(this.baseLimiter['config'].maxRequests * adjustmentFactor)
    };

    const tempLimiter = new RateLimiter(this.redis, adjustedConfig, 'adaptive');
    return tempLimiter.checkLimit(identifier);
  }

  private calculateLoadLevel(metrics: {
    cpuUsage: number;
    memoryUsage: number;
    queueSize: number;
  }): 'low' | 'medium' | 'high' {
    const { cpu, memory, queue } = this.loadThresholds;
    
    if (metrics.cpuUsage > cpu || metrics.memoryUsage > memory || metrics.queueSize > queue) {
      return 'high';
    } else if (metrics.cpuUsage > cpu * 0.7 || metrics.memoryUsage > memory * 0.7 || metrics.queueSize > queue * 0.7) {
      return 'medium';
    }
    
    return 'low';
  }

  private getAdjustmentFactor(loadLevel: 'low' | 'medium' | 'high'): number {
    return this.adjustmentFactors[loadLevel];
  }
}

// Distributed rate limiter for multi-instance deployments
export class DistributedRateLimiter {
  private redis: Redis;
  private instanceId: string;
  private syncInterval: number;

  constructor(redis: Redis, instanceId: string, syncInterval = 5000) {
    this.redis = redis;
    this.instanceId = instanceId;
    this.syncInterval = syncInterval;
  }

  async checkDistributedLimit(
    identifier: string,
    windowMs: number,
    maxRequests: number
  ): Promise<RateLimitResult> {
    const window = Math.floor(Date.now() / windowMs);
    const key = `distributed_rate_limit:${identifier}:${window}`;
    
    try {
      // Use Lua script for atomic operations
      const luaScript = `
        local key = KEYS[1]
        local max_requests = tonumber(ARGV[1])
        local ttl = tonumber(ARGV[2])
        local instance_id = ARGV[3]
        
        local current = redis.call('HGET', key, 'total') or 0
        current = tonumber(current)
        
        if current >= max_requests then
          return {current, max_requests - current, 0}
        end
        
        redis.call('HINCRBY', key, 'total', 1)
        redis.call('HINCRBY', key, instance_id, 1)
        redis.call('EXPIRE', key, ttl)
        
        local new_total = current + 1
        return {new_total, max_requests - new_total, 1}
      `;

      const result = await this.redis.eval(
        luaScript,
        1,
        key,
        maxRequests.toString(),
        Math.ceil(windowMs / 1000).toString(),
        this.instanceId
      ) as [number, number, number];

      const [totalHits, remaining, allowed] = result;
      const resetTime = (window + 1) * windowMs;

      return {
        allowed: allowed === 1,
        remaining: Math.max(0, remaining),
        resetTime,
        totalHits
      };
    } catch (error) {
      logger.error('Distributed rate limiter error', { error, identifier, key });
      // Fail open
      return {
        allowed: true,
        remaining: maxRequests,
        resetTime: Date.now() + windowMs,
        totalHits: 0
      };
    }
  }

  async getInstanceStats(identifier: string, windowMs: number): Promise<Record<string, number>> {
    const window = Math.floor(Date.now() / windowMs);
    const key = `distributed_rate_limit:${identifier}:${window}`;
    
    try {
      const stats = await this.redis.hgetall(key);
      const result: Record<string, number> = {};
      
      for (const [instance, count] of Object.entries(stats)) {
        if (instance !== 'total') {
          result[instance] = parseInt(count, 10);
        }
      }
      
      return result;
    } catch (error) {
      logger.error('Failed to get instance stats', { error, identifier });
      return {};
    }
  }
}

// Rate limiter factory
export class RateLimiterFactory {
  private redis: Redis;
  private config: any;

  constructor(redis: Redis, config: any) {
    this.redis = redis;
    this.config = config;
  }

  createNotificationRateLimiter(): NotificationRateLimiter {
    return new NotificationRateLimiter(this.redis, this.config.notification);
  }

  createChannelRateLimiter(): ChannelRateLimiter {
    return new ChannelRateLimiter(this.redis, this.config.channel);
  }

  createAdaptiveRateLimiter(): AdaptiveRateLimiter {
    return new AdaptiveRateLimiter(this.redis, this.config.adaptive);
  }

  createDistributedRateLimiter(instanceId: string): DistributedRateLimiter {
    return new DistributedRateLimiter(this.redis, instanceId, this.config.distributed?.syncInterval);
  }

  createCustomRateLimiter(config: RateLimitConfig, keyPrefix?: string): RateLimiter {
    return new RateLimiter(this.redis, config, keyPrefix);
  }
}