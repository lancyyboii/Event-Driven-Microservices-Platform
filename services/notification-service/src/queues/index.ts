import Bull, { Queue, Job, JobOptions } from 'bull';
import Redis from 'ioredis';
import { logger } from '@/utils/logger';
import { 
  EmailJob, 
  SmsJob, 
  PushJob, 
  InAppJob,
  WebhookJob,
  ScheduledJob,
  RetryJob 
} from '@/types';

export interface QueueConfig {
  redis: {
    host: string;
    port: number;
    password?: string;
    db?: number;
  };
  defaultJobOptions: JobOptions;
  concurrency: {
    email: number;
    sms: number;
    push: number;
    inApp: number;
    webhook: number;
    scheduled: number;
    retry: number;
  };
  retryOptions: {
    attempts: number;
    backoff: {
      type: string;
      delay: number;
    };
  };
}

export class QueueManager {
  private redis: Redis;
  private queues: Map<string, Queue> = new Map();
  private config: QueueConfig;

  // Queue instances
  public emailQueue: Queue<EmailJob>;
  public smsQueue: Queue<SmsJob>;
  public pushQueue: Queue<PushJob>;
  public inAppQueue: Queue<InAppJob>;
  public webhookQueue: Queue<WebhookJob>;
  public scheduledQueue: Queue<ScheduledJob>;
  public retryQueue: Queue<RetryJob>;

  constructor(config: QueueConfig) {
    this.config = config;
    this.redis = new Redis(config.redis);
    this.initializeQueues();
  }

  private initializeQueues(): void {
    const queueOptions = {
      redis: this.config.redis,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: this.config.retryOptions.attempts,
        backoff: this.config.retryOptions.backoff,
        ...this.config.defaultJobOptions
      }
    };

    // Initialize all queues
    this.emailQueue = new Bull('email-notifications', queueOptions);
    this.smsQueue = new Bull('sms-notifications', queueOptions);
    this.pushQueue = new Bull('push-notifications', queueOptions);
    this.inAppQueue = new Bull('inapp-notifications', queueOptions);
    this.webhookQueue = new Bull('webhook-notifications', queueOptions);
    this.scheduledQueue = new Bull('scheduled-notifications', queueOptions);
    this.retryQueue = new Bull('retry-notifications', queueOptions);

    // Store queues in map for easy access
    this.queues.set('email', this.emailQueue);
    this.queues.set('sms', this.smsQueue);
    this.queues.set('push', this.pushQueue);
    this.queues.set('inApp', this.inAppQueue);
    this.queues.set('webhook', this.webhookQueue);
    this.queues.set('scheduled', this.scheduledQueue);
    this.queues.set('retry', this.retryQueue);

    this.setupQueueEvents();
  }

  private setupQueueEvents(): void {
    for (const [name, queue] of this.queues) {
      queue.on('completed', (job: Job) => {
        logger.info(`${name} job completed`, {
          jobId: job.id,
          queueName: name,
          duration: Date.now() - job.processedOn!
        });
      });

      queue.on('failed', (job: Job, error: Error) => {
        logger.error(`${name} job failed`, {
          jobId: job.id,
          queueName: name,
          error: error.message,
          attempts: job.attemptsMade,
          data: job.data
        });
      });

      queue.on('stalled', (job: Job) => {
        logger.warn(`${name} job stalled`, {
          jobId: job.id,
          queueName: name
        });
      });

      queue.on('progress', (job: Job, progress: number) => {
        logger.debug(`${name} job progress`, {
          jobId: job.id,
          queueName: name,
          progress
        });
      });

      queue.on('waiting', (jobId: string) => {
        logger.debug(`${name} job waiting`, {
          jobId,
          queueName: name
        });
      });

      queue.on('active', (job: Job) => {
        logger.debug(`${name} job active`, {
          jobId: job.id,
          queueName: name
        });
      });

      queue.on('removed', (job: Job) => {
        logger.debug(`${name} job removed`, {
          jobId: job.id,
          queueName: name
        });
      });

      queue.on('cleaned', (jobs: Job[], type: string) => {
        logger.info(`${name} queue cleaned`, {
          queueName: name,
          jobCount: jobs.length,
          type
        });
      });

      queue.on('error', (error: Error) => {
        logger.error(`${name} queue error`, {
          queueName: name,
          error: error.message
        });
      });
    }
  }

  // Email queue methods
  async addEmailJob(data: EmailJob, options?: JobOptions): Promise<Job<EmailJob>> {
    try {
      const job = await this.emailQueue.add(data, {
        priority: this.getPriority(data.priority),
        delay: data.scheduledFor ? new Date(data.scheduledFor).getTime() - Date.now() : 0,
        ...options
      });

      logger.info('Email job added to queue', {
        jobId: job.id,
        notificationId: data.notificationId,
        recipients: data.recipients.length
      });

      return job;
    } catch (error) {
      logger.error('Failed to add email job to queue', { error, data });
      throw error;
    }
  }

  // SMS queue methods
  async addSmsJob(data: SmsJob, options?: JobOptions): Promise<Job<SmsJob>> {
    try {
      const job = await this.smsQueue.add(data, {
        priority: this.getPriority(data.priority),
        delay: data.scheduledFor ? new Date(data.scheduledFor).getTime() - Date.now() : 0,
        ...options
      });

      logger.info('SMS job added to queue', {
        jobId: job.id,
        notificationId: data.notificationId,
        recipients: data.recipients.length
      });

      return job;
    } catch (error) {
      logger.error('Failed to add SMS job to queue', { error, data });
      throw error;
    }
  }

  // Push notification queue methods
  async addPushJob(data: PushJob, options?: JobOptions): Promise<Job<PushJob>> {
    try {
      const job = await this.pushQueue.add(data, {
        priority: this.getPriority(data.priority),
        delay: data.scheduledFor ? new Date(data.scheduledFor).getTime() - Date.now() : 0,
        ...options
      });

      logger.info('Push job added to queue', {
        jobId: job.id,
        notificationId: data.notificationId,
        recipients: data.recipients.length
      });

      return job;
    } catch (error) {
      logger.error('Failed to add push job to queue', { error, data });
      throw error;
    }
  }

  // In-app notification queue methods
  async addInAppJob(data: InAppJob, options?: JobOptions): Promise<Job<InAppJob>> {
    try {
      const job = await this.inAppQueue.add(data, {
        priority: this.getPriority(data.priority),
        delay: data.scheduledFor ? new Date(data.scheduledFor).getTime() - Date.now() : 0,
        ...options
      });

      logger.info('In-app job added to queue', {
        jobId: job.id,
        notificationId: data.notificationId,
        recipients: data.recipients.length
      });

      return job;
    } catch (error) {
      logger.error('Failed to add in-app job to queue', { error, data });
      throw error;
    }
  }

  // Webhook queue methods
  async addWebhookJob(data: WebhookJob, options?: JobOptions): Promise<Job<WebhookJob>> {
    try {
      const job = await this.webhookQueue.add(data, {
        priority: this.getPriority(data.priority),
        ...options
      });

      logger.info('Webhook job added to queue', {
        jobId: job.id,
        notificationId: data.notificationId,
        webhookUrl: data.webhookUrl
      });

      return job;
    } catch (error) {
      logger.error('Failed to add webhook job to queue', { error, data });
      throw error;
    }
  }

  // Scheduled notification queue methods
  async addScheduledJob(data: ScheduledJob, options?: JobOptions): Promise<Job<ScheduledJob>> {
    try {
      const delay = new Date(data.scheduledFor).getTime() - Date.now();
      
      const job = await this.scheduledQueue.add(data, {
        delay: Math.max(0, delay),
        ...options
      });

      logger.info('Scheduled job added to queue', {
        jobId: job.id,
        notificationId: data.notificationId,
        scheduledFor: data.scheduledFor,
        delay
      });

      return job;
    } catch (error) {
      logger.error('Failed to add scheduled job to queue', { error, data });
      throw error;
    }
  }

  // Retry queue methods
  async addRetryJob(data: RetryJob, options?: JobOptions): Promise<Job<RetryJob>> {
    try {
      const job = await this.retryQueue.add(data, {
        delay: data.retryAfter || 0,
        attempts: data.maxRetries || 3,
        ...options
      });

      logger.info('Retry job added to queue', {
        jobId: job.id,
        originalJobId: data.originalJobId,
        retryAttempt: data.retryAttempt,
        retryAfter: data.retryAfter
      });

      return job;
    } catch (error) {
      logger.error('Failed to add retry job to queue', { error, data });
      throw error;
    }
  }

  // Queue management methods
  async pauseQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.pause();
      logger.info(`Queue paused: ${queueName}`);
    }
  }

  async resumeQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.resume();
      logger.info(`Queue resumed: ${queueName}`);
    }
  }

  async pauseAllQueues(): Promise<void> {
    for (const [name, queue] of this.queues) {
      await queue.pause();
      logger.info(`Queue paused: ${name}`);
    }
  }

  async resumeAllQueues(): Promise<void> {
    for (const [name, queue] of this.queues) {
      await queue.resume();
      logger.info(`Queue resumed: ${name}`);
    }
  }

  async getQueueStats(queueName: string): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
    paused: number;
  }> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    const [waiting, active, completed, failed, delayed, paused] = await Promise.all([
      queue.getWaiting(),
      queue.getActive(),
      queue.getCompleted(),
      queue.getFailed(),
      queue.getDelayed(),
      queue.getPaused()
    ]);

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
      delayed: delayed.length,
      paused: paused.length
    };
  }

  async getAllQueueStats(): Promise<Record<string, any>> {
    const stats: Record<string, any> = {};
    
    for (const queueName of this.queues.keys()) {
      stats[queueName] = await this.getQueueStats(queueName);
    }

    return stats;
  }

  async cleanQueue(
    queueName: string,
    grace: number = 0,
    type: 'completed' | 'failed' | 'active' | 'waiting' = 'completed'
  ): Promise<Job[]> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    const cleaned = await queue.clean(grace, type);
    logger.info(`Queue cleaned: ${queueName}`, {
      type,
      grace,
      cleanedCount: cleaned.length
    });

    return cleaned;
  }

  async cleanAllQueues(
    grace: number = 0,
    type: 'completed' | 'failed' | 'active' | 'waiting' = 'completed'
  ): Promise<void> {
    for (const queueName of this.queues.keys()) {
      await this.cleanQueue(queueName, grace, type);
    }
  }

  async getJob(queueName: string, jobId: string): Promise<Job | null> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    return queue.getJob(jobId);
  }

  async removeJob(queueName: string, jobId: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    const job = await queue.getJob(jobId);
    if (job) {
      await job.remove();
      logger.info(`Job removed: ${jobId} from queue: ${queueName}`);
    }
  }

  async retryJob(queueName: string, jobId: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    const job = await queue.getJob(jobId);
    if (job) {
      await job.retry();
      logger.info(`Job retried: ${jobId} from queue: ${queueName}`);
    }
  }

  async promoteJob(queueName: string, jobId: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    const job = await queue.getJob(jobId);
    if (job) {
      await job.promote();
      logger.info(`Job promoted: ${jobId} from queue: ${queueName}`);
    }
  }

  // Utility methods
  private getPriority(priority: string): number {
    switch (priority.toLowerCase()) {
      case 'critical':
        return 1;
      case 'high':
        return 2;
      case 'normal':
        return 3;
      case 'low':
        return 4;
      default:
        return 3;
    }
  }

  async getQueueHealth(): Promise<{
    healthy: boolean;
    queues: Record<string, {
      healthy: boolean;
      stats: any;
      errors?: string[];
    }>;
  }> {
    const health: any = {
      healthy: true,
      queues: {}
    };

    for (const [name, queue] of this.queues) {
      try {
        const stats = await this.getQueueStats(name);
        const queueHealth = {
          healthy: true,
          stats
        };

        // Check for unhealthy conditions
        if (stats.failed > 100) {
          queueHealth.healthy = false;
          queueHealth.errors = ['High number of failed jobs'];
        }

        if (stats.waiting > 10000) {
          queueHealth.healthy = false;
          queueHealth.errors = queueHealth.errors || [];
          queueHealth.errors.push('High number of waiting jobs');
        }

        health.queues[name] = queueHealth;
        
        if (!queueHealth.healthy) {
          health.healthy = false;
        }
      } catch (error) {
        health.healthy = false;
        health.queues[name] = {
          healthy: false,
          stats: null,
          errors: [error.message]
        };
      }
    }

    return health;
  }

  async close(): Promise<void> {
    logger.info('Closing queue manager...');
    
    for (const [name, queue] of this.queues) {
      try {
        await queue.close();
        logger.info(`Queue closed: ${name}`);
      } catch (error) {
        logger.error(`Failed to close queue: ${name}`, { error });
      }
    }

    await this.redis.disconnect();
    logger.info('Queue manager closed');
  }

  // Bulk operations
  async addBulkJobs(queueName: string, jobs: Array<{ data: any; options?: JobOptions }>): Promise<Job[]> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    const bulkJobs = jobs.map(job => ({
      data: job.data,
      opts: job.options || {}
    }));

    const addedJobs = await queue.addBulk(bulkJobs);
    
    logger.info(`Bulk jobs added to queue: ${queueName}`, {
      count: addedJobs.length
    });

    return addedJobs;
  }

  async drainQueue(queueName: string, delayed = false): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    await queue.drain(delayed);
    logger.info(`Queue drained: ${queueName}`, { delayed });
  }

  async obliterateQueue(queueName: string, force = false): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    await queue.obliterate({ force });
    logger.warn(`Queue obliterated: ${queueName}`, { force });
  }
}