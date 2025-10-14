import { 
  EventHandler, 
  PaymentProcessedEvent, 
  PaymentRefundedEvent
} from '../types';
import { logger } from '@/utils/logger';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class PaymentEventHandler implements EventHandler {
  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {}

  async handle(event: PaymentProcessedEvent | PaymentRefundedEvent): Promise<void> {
    try {
      switch (event.type) {
        case 'payment.processed':
          await this.handlePaymentProcessed(event as PaymentProcessedEvent);
          break;
        case 'payment.refunded':
          await this.handlePaymentRefunded(event as PaymentRefundedEvent);
          break;
        default:
          logger.warn('Unknown payment event type', { eventType: event.type });
      }
    } catch (error) {
      logger.error('Failed to handle payment event', {
        eventId: event.id,
        eventType: event.type,
        userId: event.userId,
        error
      });
      throw error;
    }
  }

  private async handlePaymentProcessed(event: PaymentProcessedEvent): Promise<void> {
    const { 
      paymentId, 
      orderId, 
      userId, 
      amount, 
      currency, 
      method, 
      status,
      transactionId,
      failureReason 
    } = event.data;

    logger.info('Processing payment processed event', {
      eventId: event.id,
      paymentId,
      orderId,
      userId,
      status
    });

    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found', { userId });
        return;
      }

      switch (status) {
        case 'success':
          await this.sendPaymentSuccessNotifications(
            userPrefs,
            paymentId,
            orderId,
            amount,
            currency,
            method,
            transactionId
          );
          break;
        case 'failed':
          await this.sendPaymentFailedNotifications(
            userPrefs,
            paymentId,
            orderId,
            amount,
            currency,
            method,
            failureReason
          );
          break;
        case 'pending':
          await this.sendPaymentPendingNotifications(
            userPrefs,
            paymentId,
            orderId,
            amount,
            currency,
            method
          );
          break;
      }

      logger.info('Payment processed event handled successfully', {
        eventId: event.id,
        paymentId,
        userId,
        status
      });

    } catch (error) {
      logger.error('Failed to process payment processed event', {
        eventId: event.id,
        paymentId,
        userId,
        error
      });
      throw error;
    }
  }

  private async handlePaymentRefunded(event: PaymentRefundedEvent): Promise<void> {
    const { 
      paymentId, 
      orderId, 
      userId, 
      refundAmount, 
      currency, 
      reason,
      refundId 
    } = event.data;

    logger.info('Processing payment refunded event', {
      eventId: event.id,
      paymentId,
      orderId,
      userId,
      refundAmount
    });

    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found', { userId });
        return;
      }

      await this.sendPaymentRefundedNotifications(
        userPrefs,
        paymentId,
        orderId,
        refundAmount,
        currency,
        reason,
        refundId
      );

      logger.info('Payment refunded event handled successfully', {
        eventId: event.id,
        paymentId,
        userId
      });

    } catch (error) {
      logger.error('Failed to process payment refunded event', {
        eventId: event.id,
        paymentId,
        userId,
        error
      });
      throw error;
    }
  }

  private async sendPaymentSuccessNotifications(
    userPrefs: any,
    paymentId: string,
    orderId: string,
    amount: number,
    currency: string,
    method: string,
    transactionId?: string
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      paymentId,
      orderId,
      amount,
      currency,
      method,
      transactionId,
      paymentDate: new Date().toISOString()
    };

    // Send email notification
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      try {
        const template = await this.templateService.getBySlug('payment-success-email');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'email',
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addEmailJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'high'
          });

          logger.info('Payment success email notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment success email', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send SMS notification for high-value payments
    if (userPrefs.channels.sms.enabled && userPrefs.phone && amount >= 100) {
      try {
        const template = await this.templateService.getBySlug('payment-success-sms');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'sms',
            templateId: template.id,
            recipient: { phone: userPrefs.phone },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addSmsJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { phone: userPrefs.phone },
            data,
            priority: 'high'
          });

          logger.info('Payment success SMS notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment success SMS', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send push notification
    if (userPrefs.channels.push.enabled) {
      try {
        const template = await this.templateService.getBySlug('payment-success-push');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'push',
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal',
            scheduledFor: new Date()
          });

          await this.queueManager.addPushJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal'
          });

          logger.info('Payment success push notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment success push', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send in-app notification
    if (userPrefs.channels.inApp.enabled) {
      try {
        const template = await this.templateService.getBySlug('payment-success-inapp');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'inApp',
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal',
            scheduledFor: new Date()
          });

          await this.queueManager.addInAppJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal'
          });

          logger.info('Payment success in-app notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment success in-app', {
          userId,
          paymentId,
          error
        });
      }
    }
  }

  private async sendPaymentFailedNotifications(
    userPrefs: any,
    paymentId: string,
    orderId: string,
    amount: number,
    currency: string,
    method: string,
    failureReason?: string
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      paymentId,
      orderId,
      amount,
      currency,
      method,
      failureReason,
      failureDate: new Date().toISOString(),
      retryUrl: `${process.env.FRONTEND_URL}/orders/${orderId}/payment`
    };

    // Send email notification
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      try {
        const template = await this.templateService.getBySlug('payment-failed-email');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'email',
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addEmailJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'high'
          });

          logger.info('Payment failed email notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment failed email', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send SMS notification for critical payment failures
    if (userPrefs.channels.sms.enabled && userPrefs.phone) {
      try {
        const template = await this.templateService.getBySlug('payment-failed-sms');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'sms',
            templateId: template.id,
            recipient: { phone: userPrefs.phone },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addSmsJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { phone: userPrefs.phone },
            data,
            priority: 'high'
          });

          logger.info('Payment failed SMS notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment failed SMS', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send push notification
    if (userPrefs.channels.push.enabled) {
      try {
        const template = await this.templateService.getBySlug('payment-failed-push');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'push',
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addPushJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'high'
          });

          logger.info('Payment failed push notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment failed push', {
          userId,
          paymentId,
          error
        });
      }
    }
  }

  private async sendPaymentPendingNotifications(
    userPrefs: any,
    paymentId: string,
    orderId: string,
    amount: number,
    currency: string,
    method: string
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      paymentId,
      orderId,
      amount,
      currency,
      method,
      pendingDate: new Date().toISOString()
    };

    // Send email notification for pending payments
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      try {
        const template = await this.templateService.getBySlug('payment-pending-email');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'email',
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'normal',
            scheduledFor: new Date()
          });

          await this.queueManager.addEmailJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'normal'
          });

          logger.info('Payment pending email notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment pending email', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send in-app notification
    if (userPrefs.channels.inApp.enabled) {
      try {
        const template = await this.templateService.getBySlug('payment-pending-inapp');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'inApp',
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal',
            scheduledFor: new Date()
          });

          await this.queueManager.addInAppJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal'
          });

          logger.info('Payment pending in-app notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment pending in-app', {
          userId,
          paymentId,
          error
        });
      }
    }
  }

  private async sendPaymentRefundedNotifications(
    userPrefs: any,
    paymentId: string,
    orderId: string,
    refundAmount: number,
    currency: string,
    reason: string,
    refundId: string
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      paymentId,
      orderId,
      refundAmount,
      currency,
      reason,
      refundId,
      refundDate: new Date().toISOString()
    };

    // Send email notification
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      try {
        const template = await this.templateService.getBySlug('payment-refunded-email');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'email',
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addEmailJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { email: userPrefs.email },
            data,
            priority: 'high'
          });

          logger.info('Payment refunded email notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment refunded email', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send SMS notification for significant refunds
    if (userPrefs.channels.sms.enabled && userPrefs.phone && refundAmount >= 50) {
      try {
        const template = await this.templateService.getBySlug('payment-refunded-sms');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'sms',
            templateId: template.id,
            recipient: { phone: userPrefs.phone },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addSmsJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { phone: userPrefs.phone },
            data,
            priority: 'high'
          });

          logger.info('Payment refunded SMS notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment refunded SMS', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send push notification
    if (userPrefs.channels.push.enabled) {
      try {
        const template = await this.templateService.getBySlug('payment-refunded-push');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'push',
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal',
            scheduledFor: new Date()
          });

          await this.queueManager.addPushJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal'
          });

          logger.info('Payment refunded push notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment refunded push', {
          userId,
          paymentId,
          error
        });
      }
    }

    // Send in-app notification
    if (userPrefs.channels.inApp.enabled) {
      try {
        const template = await this.templateService.getBySlug('payment-refunded-inapp');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'transactional',
            channel: 'inApp',
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal',
            scheduledFor: new Date()
          });

          await this.queueManager.addInAppJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { userId },
            data,
            priority: 'normal'
          });

          logger.info('Payment refunded in-app notification queued', {
            userId,
            paymentId,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send payment refunded in-app', {
          userId,
          paymentId,
          error
        });
      }
    }
  }
}