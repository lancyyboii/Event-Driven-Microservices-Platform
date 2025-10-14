import { Job } from 'bull';
import { logger } from '@/utils/logger';
import { 
  EmailJob, 
  SmsJob, 
  PushJob, 
  InAppJob,
  WebhookJob,
  ScheduledJob,
  RetryJob,
  EmailService,
  SmsService,
  PushService,
  NotificationService
} from '@/types';
import { NotificationModel } from '@/models/notification';
import { UserPreferencesModel } from '@/models/user-preferences';
import { templateEngine } from '@/utils/template-engine';
import { QueueManager } from './index';

export class QueueProcessors {
  private emailService: EmailService;
  private smsService: SmsService;
  private pushService: PushService;
  private notificationService: NotificationService;
  private queueManager: QueueManager;
  private notificationModel: NotificationModel;
  private userPreferencesModel: UserPreferencesModel;

  constructor(
    emailService: EmailService,
    smsService: SmsService,
    pushService: PushService,
    notificationService: NotificationService,
    queueManager: QueueManager,
    notificationModel: NotificationModel,
    userPreferencesModel: UserPreferencesModel
  ) {
    this.emailService = emailService;
    this.smsService = smsService;
    this.pushService = pushService;
    this.notificationService = notificationService;
    this.queueManager = queueManager;
    this.notificationModel = notificationModel;
    this.userPreferencesModel = userPreferencesModel;

    this.setupProcessors();
  }

  private setupProcessors(): void {
    // Email processor
    this.queueManager.emailQueue.process(
      'email-notification',
      this.queueManager.config.concurrency.email,
      this.processEmailJob.bind(this)
    );

    // SMS processor
    this.queueManager.smsQueue.process(
      'sms-notification',
      this.queueManager.config.concurrency.sms,
      this.processSmsJob.bind(this)
    );

    // Push notification processor
    this.queueManager.pushQueue.process(
      'push-notification',
      this.queueManager.config.concurrency.push,
      this.processPushJob.bind(this)
    );

    // In-app notification processor
    this.queueManager.inAppQueue.process(
      'inapp-notification',
      this.queueManager.config.concurrency.inApp,
      this.processInAppJob.bind(this)
    );

    // Webhook processor
    this.queueManager.webhookQueue.process(
      'webhook-notification',
      this.queueManager.config.concurrency.webhook,
      this.processWebhookJob.bind(this)
    );

    // Scheduled notification processor
    this.queueManager.scheduledQueue.process(
      'scheduled-notification',
      this.queueManager.config.concurrency.scheduled,
      this.processScheduledJob.bind(this)
    );

    // Retry processor
    this.queueManager.retryQueue.process(
      'retry-notification',
      this.queueManager.config.concurrency.retry,
      this.processRetryJob.bind(this)
    );
  }

  async processEmailJob(job: Job<EmailJob>): Promise<void> {
    const { notificationId, recipients, content, templateId, templateData, metadata } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing email job', { jobId: job.id, notificationId });

      // Update notification status
      await this.notificationModel.updateStatus(notificationId, 'processing');
      await job.progress(20);

      // Process each recipient
      const results = [];
      for (let i = 0; i < recipients.length; i++) {
        const recipient = recipients[i];
        
        try {
          // Check user preferences
          if (recipient.userId) {
            const preferences = await this.userPreferencesModel.findByUserId(recipient.userId);
            if (preferences && !this.shouldSendNotification(preferences, 'email', metadata?.category)) {
              logger.info('Skipping email due to user preferences', {
                userId: recipient.userId,
                notificationId
              });
              continue;
            }
          }

          // Render content if template is used
          let emailContent = content;
          if (templateId && templateData) {
            const renderResult = templateEngine.renderTemplate(
              content.htmlBody || content.textBody || '',
              {
                user: recipient.userId ? await this.getUserData(recipient.userId) : undefined,
                data: templateData,
                metadata: {
                  timestamp: new Date().toISOString(),
                  source: metadata?.source || 'notification-service',
                  locale: recipient.language || 'en',
                  timezone: recipient.timezone || 'UTC'
                }
              }
            );

            if (renderResult.success) {
              emailContent = {
                ...content,
                htmlBody: renderResult.content,
                textBody: renderResult.content
              };
            }
          }

          // Send email
          const result = await this.emailService.sendEmail({
            to: recipient.email,
            subject: emailContent.subject,
            htmlBody: emailContent.htmlBody,
            textBody: emailContent.textBody,
            attachments: emailContent.attachments,
            replyTo: emailContent.replyTo,
            cc: emailContent.cc,
            bcc: emailContent.bcc,
            metadata: {
              notificationId,
              userId: recipient.userId,
              jobId: job.id?.toString()
            }
          });

          results.push({
            recipient: recipient.email,
            success: result.success,
            messageId: result.messageId,
            error: result.error
          });

          // Update delivery attempt
          if (recipient.userId) {
            await this.notificationModel.addDeliveryAttempt(notificationId, {
              channel: 'email',
              recipient: recipient.email,
              status: result.success ? 'delivered' : 'failed',
              timestamp: new Date(),
              error: result.error,
              metadata: {
                messageId: result.messageId,
                provider: result.provider
              }
            });
          }

        } catch (error) {
          logger.error('Failed to send email to recipient', {
            error,
            recipient: recipient.email,
            notificationId,
            jobId: job.id
          });

          results.push({
            recipient: recipient.email,
            success: false,
            error: error.message
          });
        }

        // Update progress
        await job.progress(20 + (60 * (i + 1) / recipients.length));
      }

      // Update final status
      const successCount = results.filter(r => r.success).length;
      const finalStatus = successCount === recipients.length ? 'sent' : 
                         successCount > 0 ? 'partially_sent' : 'failed';

      await this.notificationModel.updateStatus(notificationId, finalStatus);
      await job.progress(90);

      // Send webhook if configured
      if (metadata?.webhookUrl) {
        await this.queueManager.addWebhookJob({
          notificationId,
          webhookUrl: metadata.webhookUrl,
          event: 'notification.sent',
          data: {
            notificationId,
            status: finalStatus,
            results,
            timestamp: new Date().toISOString()
          },
          priority: 'normal'
        });
      }

      await job.progress(100);
      logger.info('Email job completed', {
        jobId: job.id,
        notificationId,
        successCount,
        totalCount: recipients.length
      });

    } catch (error) {
      logger.error('Email job failed', {
        error,
        jobId: job.id,
        notificationId
      });

      await this.notificationModel.updateStatus(notificationId, 'failed');
      throw error;
    }
  }

  async processSmsJob(job: Job<SmsJob>): Promise<void> {
    const { notificationId, recipients, content, templateId, templateData, metadata } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing SMS job', { jobId: job.id, notificationId });

      await this.notificationModel.updateStatus(notificationId, 'processing');
      await job.progress(20);

      const results = [];
      for (let i = 0; i < recipients.length; i++) {
        const recipient = recipients[i];
        
        try {
          // Check user preferences
          if (recipient.userId) {
            const preferences = await this.userPreferencesModel.findByUserId(recipient.userId);
            if (preferences && !this.shouldSendNotification(preferences, 'sms', metadata?.category)) {
              logger.info('Skipping SMS due to user preferences', {
                userId: recipient.userId,
                notificationId
              });
              continue;
            }
          }

          // Render content if template is used
          let smsContent = content;
          if (templateId && templateData) {
            const renderResult = templateEngine.renderTemplate(
              content.message,
              {
                user: recipient.userId ? await this.getUserData(recipient.userId) : undefined,
                data: templateData,
                metadata: {
                  timestamp: new Date().toISOString(),
                  source: metadata?.source || 'notification-service',
                  locale: recipient.language || 'en',
                  timezone: recipient.timezone || 'UTC'
                }
              }
            );

            if (renderResult.success) {
              smsContent = {
                ...content,
                message: renderResult.content
              };
            }
          }

          // Send SMS
          const result = await this.smsService.sendSms({
            to: recipient.phone,
            message: smsContent.message,
            mediaUrls: smsContent.mediaUrls,
            metadata: {
              notificationId,
              userId: recipient.userId,
              jobId: job.id?.toString()
            }
          });

          results.push({
            recipient: recipient.phone,
            success: result.success,
            messageId: result.messageId,
            error: result.error
          });

          // Update delivery attempt
          if (recipient.userId) {
            await this.notificationModel.addDeliveryAttempt(notificationId, {
              channel: 'sms',
              recipient: recipient.phone,
              status: result.success ? 'delivered' : 'failed',
              timestamp: new Date(),
              error: result.error,
              metadata: {
                messageId: result.messageId,
                provider: result.provider
              }
            });
          }

        } catch (error) {
          logger.error('Failed to send SMS to recipient', {
            error,
            recipient: recipient.phone,
            notificationId,
            jobId: job.id
          });

          results.push({
            recipient: recipient.phone,
            success: false,
            error: error.message
          });
        }

        await job.progress(20 + (60 * (i + 1) / recipients.length));
      }

      const successCount = results.filter(r => r.success).length;
      const finalStatus = successCount === recipients.length ? 'sent' : 
                         successCount > 0 ? 'partially_sent' : 'failed';

      await this.notificationModel.updateStatus(notificationId, finalStatus);
      await job.progress(90);

      if (metadata?.webhookUrl) {
        await this.queueManager.addWebhookJob({
          notificationId,
          webhookUrl: metadata.webhookUrl,
          event: 'notification.sent',
          data: {
            notificationId,
            status: finalStatus,
            results,
            timestamp: new Date().toISOString()
          },
          priority: 'normal'
        });
      }

      await job.progress(100);
      logger.info('SMS job completed', {
        jobId: job.id,
        notificationId,
        successCount,
        totalCount: recipients.length
      });

    } catch (error) {
      logger.error('SMS job failed', {
        error,
        jobId: job.id,
        notificationId
      });

      await this.notificationModel.updateStatus(notificationId, 'failed');
      throw error;
    }
  }

  async processPushJob(job: Job<PushJob>): Promise<void> {
    const { notificationId, recipients, content, templateId, templateData, metadata } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing push job', { jobId: job.id, notificationId });

      await this.notificationModel.updateStatus(notificationId, 'processing');
      await job.progress(20);

      const results = [];
      for (let i = 0; i < recipients.length; i++) {
        const recipient = recipients[i];
        
        try {
          // Check user preferences
          if (recipient.userId) {
            const preferences = await this.userPreferencesModel.findByUserId(recipient.userId);
            if (preferences && !this.shouldSendNotification(preferences, 'push', metadata?.category)) {
              logger.info('Skipping push notification due to user preferences', {
                userId: recipient.userId,
                notificationId
              });
              continue;
            }
          }

          // Render content if template is used
          let pushContent = content;
          if (templateId && templateData) {
            const titleResult = templateEngine.renderTemplate(
              content.title,
              {
                user: recipient.userId ? await this.getUserData(recipient.userId) : undefined,
                data: templateData,
                metadata: {
                  timestamp: new Date().toISOString(),
                  source: metadata?.source || 'notification-service',
                  locale: recipient.language || 'en',
                  timezone: recipient.timezone || 'UTC'
                }
              }
            );

            const bodyResult = templateEngine.renderTemplate(
              content.body,
              {
                user: recipient.userId ? await this.getUserData(recipient.userId) : undefined,
                data: templateData,
                metadata: {
                  timestamp: new Date().toISOString(),
                  source: metadata?.source || 'notification-service',
                  locale: recipient.language || 'en',
                  timezone: recipient.timezone || 'UTC'
                }
              }
            );

            if (titleResult.success && bodyResult.success) {
              pushContent = {
                ...content,
                title: titleResult.content,
                body: bodyResult.content
              };
            }
          }

          // Send push notification to all device tokens
          for (const token of recipient.deviceTokens) {
            const result = await this.pushService.sendPushNotification({
              token,
              title: pushContent.title,
              body: pushContent.body,
              icon: pushContent.icon,
              badge: pushContent.badge,
              sound: pushContent.sound,
              data: pushContent.data,
              actions: pushContent.actions,
              metadata: {
                notificationId,
                userId: recipient.userId,
                jobId: job.id?.toString()
              }
            });

            results.push({
              recipient: token,
              success: result.success,
              messageId: result.messageId,
              error: result.error
            });

            // Update delivery attempt
            if (recipient.userId) {
              await this.notificationModel.addDeliveryAttempt(notificationId, {
                channel: 'push',
                recipient: token,
                status: result.success ? 'delivered' : 'failed',
                timestamp: new Date(),
                error: result.error,
                metadata: {
                  messageId: result.messageId,
                  provider: result.provider
                }
              });
            }
          }

        } catch (error) {
          logger.error('Failed to send push notification to recipient', {
            error,
            recipient: recipient.deviceTokens,
            notificationId,
            jobId: job.id
          });

          results.push({
            recipient: recipient.deviceTokens.join(','),
            success: false,
            error: error.message
          });
        }

        await job.progress(20 + (60 * (i + 1) / recipients.length));
      }

      const successCount = results.filter(r => r.success).length;
      const finalStatus = successCount === results.length ? 'sent' : 
                         successCount > 0 ? 'partially_sent' : 'failed';

      await this.notificationModel.updateStatus(notificationId, finalStatus);
      await job.progress(90);

      if (metadata?.webhookUrl) {
        await this.queueManager.addWebhookJob({
          notificationId,
          webhookUrl: metadata.webhookUrl,
          event: 'notification.sent',
          data: {
            notificationId,
            status: finalStatus,
            results,
            timestamp: new Date().toISOString()
          },
          priority: 'normal'
        });
      }

      await job.progress(100);
      logger.info('Push job completed', {
        jobId: job.id,
        notificationId,
        successCount,
        totalCount: results.length
      });

    } catch (error) {
      logger.error('Push job failed', {
        error,
        jobId: job.id,
        notificationId
      });

      await this.notificationModel.updateStatus(notificationId, 'failed');
      throw error;
    }
  }

  async processInAppJob(job: Job<InAppJob>): Promise<void> {
    const { notificationId, recipients, content, templateId, templateData, metadata } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing in-app job', { jobId: job.id, notificationId });

      await this.notificationModel.updateStatus(notificationId, 'processing');
      await job.progress(20);

      const results = [];
      for (let i = 0; i < recipients.length; i++) {
        const recipient = recipients[i];
        
        try {
          // Check user preferences
          if (recipient.userId) {
            const preferences = await this.userPreferencesModel.findByUserId(recipient.userId);
            if (preferences && !this.shouldSendNotification(preferences, 'inApp', metadata?.category)) {
              logger.info('Skipping in-app notification due to user preferences', {
                userId: recipient.userId,
                notificationId
              });
              continue;
            }
          }

          // Render content if template is used
          let inAppContent = content;
          if (templateId && templateData) {
            const titleResult = templateEngine.renderTemplate(
              content.title,
              {
                user: recipient.userId ? await this.getUserData(recipient.userId) : undefined,
                data: templateData,
                metadata: {
                  timestamp: new Date().toISOString(),
                  source: metadata?.source || 'notification-service',
                  locale: recipient.language || 'en',
                  timezone: recipient.timezone || 'UTC'
                }
              }
            );

            const messageResult = templateEngine.renderTemplate(
              content.message,
              {
                user: recipient.userId ? await this.getUserData(recipient.userId) : undefined,
                data: templateData,
                metadata: {
                  timestamp: new Date().toISOString(),
                  source: metadata?.source || 'notification-service',
                  locale: recipient.language || 'en',
                  timezone: recipient.timezone || 'UTC'
                }
              }
            );

            if (titleResult.success && messageResult.success) {
              inAppContent = {
                ...content,
                title: titleResult.content,
                message: messageResult.content
              };
            }
          }

          // Store in-app notification
          const result = await this.notificationService.createInAppNotification({
            userId: recipient.userId!,
            title: inAppContent.title,
            message: inAppContent.message,
            actionUrl: inAppContent.actionUrl,
            actionText: inAppContent.actionText,
            imageUrl: inAppContent.imageUrl,
            metadata: {
              notificationId,
              jobId: job.id?.toString(),
              category: metadata?.category
            }
          });

          results.push({
            recipient: recipient.userId,
            success: result.success,
            messageId: result.id,
            error: result.error
          });

          // Update delivery attempt
          await this.notificationModel.addDeliveryAttempt(notificationId, {
            channel: 'inApp',
            recipient: recipient.userId!,
            status: result.success ? 'delivered' : 'failed',
            timestamp: new Date(),
            error: result.error,
            metadata: {
              messageId: result.id
            }
          });

        } catch (error) {
          logger.error('Failed to create in-app notification for recipient', {
            error,
            recipient: recipient.userId,
            notificationId,
            jobId: job.id
          });

          results.push({
            recipient: recipient.userId,
            success: false,
            error: error.message
          });
        }

        await job.progress(20 + (60 * (i + 1) / recipients.length));
      }

      const successCount = results.filter(r => r.success).length;
      const finalStatus = successCount === recipients.length ? 'sent' : 
                         successCount > 0 ? 'partially_sent' : 'failed';

      await this.notificationModel.updateStatus(notificationId, finalStatus);
      await job.progress(90);

      if (metadata?.webhookUrl) {
        await this.queueManager.addWebhookJob({
          notificationId,
          webhookUrl: metadata.webhookUrl,
          event: 'notification.sent',
          data: {
            notificationId,
            status: finalStatus,
            results,
            timestamp: new Date().toISOString()
          },
          priority: 'normal'
        });
      }

      await job.progress(100);
      logger.info('In-app job completed', {
        jobId: job.id,
        notificationId,
        successCount,
        totalCount: recipients.length
      });

    } catch (error) {
      logger.error('In-app job failed', {
        error,
        jobId: job.id,
        notificationId
      });

      await this.notificationModel.updateStatus(notificationId, 'failed');
      throw error;
    }
  }

  async processWebhookJob(job: Job<WebhookJob>): Promise<void> {
    const { notificationId, webhookUrl, event, data, headers, retryCount = 0 } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing webhook job', { jobId: job.id, notificationId, webhookUrl });

      // Send webhook
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'NotificationService/1.0',
          ...headers
        },
        body: JSON.stringify({
          event,
          data,
          timestamp: new Date().toISOString(),
          notificationId
        })
      });

      await job.progress(50);

      if (response.ok) {
        await job.progress(100);
        logger.info('Webhook sent successfully', {
          jobId: job.id,
          notificationId,
          webhookUrl,
          status: response.status
        });
      } else {
        throw new Error(`Webhook failed with status: ${response.status}`);
      }

    } catch (error) {
      logger.error('Webhook job failed', {
        error,
        jobId: job.id,
        notificationId,
        webhookUrl,
        retryCount
      });

      // Retry logic
      if (retryCount < 3) {
        await this.queueManager.addWebhookJob({
          ...job.data,
          retryCount: retryCount + 1
        }, {
          delay: Math.pow(2, retryCount) * 1000 // Exponential backoff
        });
      }

      throw error;
    }
  }

  async processScheduledJob(job: Job<ScheduledJob>): Promise<void> {
    const { notificationId, originalJobData, scheduledFor } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing scheduled job', { jobId: job.id, notificationId, scheduledFor });

      // Check if it's time to send
      if (new Date() < new Date(scheduledFor)) {
        throw new Error('Scheduled time not reached yet');
      }

      await job.progress(30);

      // Add the original job to the appropriate queue
      switch (originalJobData.type) {
        case 'email':
          await this.queueManager.addEmailJob(originalJobData as EmailJob);
          break;
        case 'sms':
          await this.queueManager.addSmsJob(originalJobData as SmsJob);
          break;
        case 'push':
          await this.queueManager.addPushJob(originalJobData as PushJob);
          break;
        case 'inApp':
          await this.queueManager.addInAppJob(originalJobData as InAppJob);
          break;
        default:
          throw new Error(`Unknown notification type: ${originalJobData.type}`);
      }

      await job.progress(80);

      // Update notification status
      await this.notificationModel.updateStatus(notificationId, 'queued');

      await job.progress(100);
      logger.info('Scheduled job completed', { jobId: job.id, notificationId });

    } catch (error) {
      logger.error('Scheduled job failed', {
        error,
        jobId: job.id,
        notificationId
      });

      await this.notificationModel.updateStatus(notificationId, 'failed');
      throw error;
    }
  }

  async processRetryJob(job: Job<RetryJob>): Promise<void> {
    const { originalJobId, originalJobData, retryAttempt, maxRetries, notificationId } = job.data;

    try {
      await job.progress(10);
      logger.info('Processing retry job', {
        jobId: job.id,
        originalJobId,
        retryAttempt,
        maxRetries,
        notificationId
      });

      if (retryAttempt >= maxRetries) {
        await this.notificationModel.updateStatus(notificationId, 'failed');
        throw new Error('Maximum retry attempts reached');
      }

      await job.progress(30);

      // Add the original job back to the appropriate queue
      switch (originalJobData.type) {
        case 'email':
          await this.queueManager.addEmailJob(originalJobData as EmailJob);
          break;
        case 'sms':
          await this.queueManager.addSmsJob(originalJobData as SmsJob);
          break;
        case 'push':
          await this.queueManager.addPushJob(originalJobData as PushJob);
          break;
        case 'inApp':
          await this.queueManager.addInAppJob(originalJobData as InAppJob);
          break;
        default:
          throw new Error(`Unknown notification type: ${originalJobData.type}`);
      }

      await job.progress(100);
      logger.info('Retry job completed', { jobId: job.id, originalJobId, retryAttempt });

    } catch (error) {
      logger.error('Retry job failed', {
        error,
        jobId: job.id,
        originalJobId,
        retryAttempt
      });

      throw error;
    }
  }

  // Helper methods
  private shouldSendNotification(
    preferences: any,
    channel: string,
    category?: string
  ): boolean {
    // Check global settings
    if (!preferences.globalSettings?.enabled) {
      return false;
    }

    // Check do not disturb
    if (preferences.globalSettings?.doNotDisturb) {
      return false;
    }

    // Check channel preferences
    const channelPrefs = preferences.preferences?.[channel];
    if (!channelPrefs?.enabled) {
      return false;
    }

    // Check category preferences
    if (category && channelPrefs[category] && !channelPrefs[category].enabled) {
      return false;
    }

    return true;
  }

  private async getUserData(userId: string): Promise<any> {
    // This would typically fetch user data from a user service
    // For now, return a placeholder
    return {
      id: userId,
      name: 'User',
      email: 'user@example.com'
    };
  }
}