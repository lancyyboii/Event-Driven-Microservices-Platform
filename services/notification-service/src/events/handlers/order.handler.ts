import { 
  EventHandler, 
  OrderCreatedEvent, 
  OrderUpdatedEvent, 
  OrderCancelledEvent,
  OrderShippedEvent,
  OrderDeliveredEvent
} from '../types';
import { logger } from '@/utils/logger';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class OrderEventHandler implements EventHandler {
  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {}

  async handle(event: OrderCreatedEvent | OrderUpdatedEvent | OrderCancelledEvent | OrderShippedEvent | OrderDeliveredEvent): Promise<void> {
    try {
      switch (event.type) {
        case 'order.created':
          await this.handleOrderCreated(event as OrderCreatedEvent);
          break;
        case 'order.updated':
          await this.handleOrderUpdated(event as OrderUpdatedEvent);
          break;
        case 'order.cancelled':
          await this.handleOrderCancelled(event as OrderCancelledEvent);
          break;
        case 'order.shipped':
          await this.handleOrderShipped(event as OrderShippedEvent);
          break;
        case 'order.delivered':
          await this.handleOrderDelivered(event as OrderDeliveredEvent);
          break;
        default:
          logger.warn('Unknown order event type', { eventType: event.type });
      }
    } catch (error) {
      logger.error('Failed to handle order event', {
        eventId: event.id,
        eventType: event.type,
        userId: event.userId,
        error
      });
      throw error;
    }
  }

  private async handleOrderCreated(event: OrderCreatedEvent): Promise<void> {
    const { 
      orderId, 
      userId, 
      customerEmail, 
      customerPhone,
      orderNumber, 
      totalAmount, 
      currency, 
      items,
      shippingAddress 
    } = event.data;

    logger.info('Processing order created event', {
      eventId: event.id,
      orderId,
      userId,
      orderNumber
    });

    try {
      // Get user preferences to determine notification channels
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      
      // Send order confirmation email
      if (userPrefs?.channels.email.enabled && customerEmail) {
        await this.sendOrderConfirmationEmail(
          userId,
          customerEmail,
          orderNumber,
          totalAmount,
          currency,
          items,
          shippingAddress
        );
      }

      // Send order confirmation SMS if phone provided and enabled
      if (userPrefs?.channels.sms.enabled && customerPhone) {
        await this.sendOrderConfirmationSms(
          userId,
          customerPhone,
          orderNumber,
          totalAmount,
          currency
        );
      }

      // Send push notification if enabled
      if (userPrefs?.channels.push.enabled) {
        await this.sendOrderConfirmationPush(
          userId,
          orderNumber,
          totalAmount,
          currency
        );
      }

      // Send in-app notification
      if (userPrefs?.channels.inApp.enabled) {
        await this.sendOrderConfirmationInApp(
          userId,
          orderNumber,
          totalAmount,
          currency
        );
      }

      logger.info('Order created event processed successfully', {
        eventId: event.id,
        orderId,
        userId
      });

    } catch (error) {
      logger.error('Failed to process order created event', {
        eventId: event.id,
        orderId,
        userId,
        error
      });
      throw error;
    }
  }

  private async handleOrderUpdated(event: OrderUpdatedEvent): Promise<void> {
    const { 
      orderId, 
      userId, 
      status, 
      previousStatus, 
      orderNumber,
      trackingNumber,
      estimatedDelivery 
    } = event.data;

    logger.info('Processing order updated event', {
      eventId: event.id,
      orderId,
      userId,
      status,
      previousStatus
    });

    try {
      // Only send notifications for significant status changes
      const significantStatuses = [
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded'
      ];

      if (!significantStatuses.includes(status)) {
        logger.info('Skipping notification for non-significant status change', {
          orderId,
          status
        });
        return;
      }

      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found', { userId });
        return;
      }

      // Send status update notifications based on the new status
      switch (status) {
        case 'confirmed':
          await this.sendOrderConfirmedNotifications(userPrefs, orderNumber);
          break;
        case 'processing':
          await this.sendOrderProcessingNotifications(userPrefs, orderNumber);
          break;
        case 'shipped':
          // This will be handled by order.shipped event
          break;
        case 'delivered':
          // This will be handled by order.delivered event
          break;
        case 'cancelled':
          // This will be handled by order.cancelled event
          break;
        case 'refunded':
          await this.sendOrderRefundedNotifications(userPrefs, orderNumber);
          break;
      }

      logger.info('Order updated event processed successfully', {
        eventId: event.id,
        orderId,
        userId,
        status
      });

    } catch (error) {
      logger.error('Failed to process order updated event', {
        eventId: event.id,
        orderId,
        userId,
        error
      });
      throw error;
    }
  }

  private async handleOrderCancelled(event: OrderCancelledEvent): Promise<void> {
    const { 
      orderId, 
      userId, 
      orderNumber, 
      reason, 
      refundAmount,
      cancelledAt 
    } = event.data;

    logger.info('Processing order cancelled event', {
      eventId: event.id,
      orderId,
      userId,
      orderNumber
    });

    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found', { userId });
        return;
      }

      // Send cancellation notifications
      await this.sendOrderCancelledNotifications(
        userPrefs,
        orderNumber,
        reason,
        refundAmount,
        cancelledAt
      );

      logger.info('Order cancelled event processed successfully', {
        eventId: event.id,
        orderId,
        userId
      });

    } catch (error) {
      logger.error('Failed to process order cancelled event', {
        eventId: event.id,
        orderId,
        userId,
        error
      });
      throw error;
    }
  }

  private async handleOrderShipped(event: OrderShippedEvent): Promise<void> {
    const { 
      orderId, 
      userId, 
      orderNumber, 
      trackingNumber, 
      carrier,
      estimatedDelivery,
      shippingAddress 
    } = event.data;

    logger.info('Processing order shipped event', {
      eventId: event.id,
      orderId,
      userId,
      orderNumber,
      trackingNumber
    });

    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found', { userId });
        return;
      }

      // Send shipping notifications
      await this.sendOrderShippedNotifications(
        userPrefs,
        orderNumber,
        trackingNumber,
        carrier,
        estimatedDelivery,
        shippingAddress
      );

      logger.info('Order shipped event processed successfully', {
        eventId: event.id,
        orderId,
        userId
      });

    } catch (error) {
      logger.error('Failed to process order shipped event', {
        eventId: event.id,
        orderId,
        userId,
        error
      });
      throw error;
    }
  }

  private async handleOrderDelivered(event: OrderDeliveredEvent): Promise<void> {
    const { 
      orderId, 
      userId, 
      orderNumber, 
      deliveredAt,
      signedBy 
    } = event.data;

    logger.info('Processing order delivered event', {
      eventId: event.id,
      orderId,
      userId,
      orderNumber
    });

    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found', { userId });
        return;
      }

      // Send delivery notifications
      await this.sendOrderDeliveredNotifications(
        userPrefs,
        orderNumber,
        deliveredAt,
        signedBy
      );

      // Schedule review request notification (delayed)
      await this.scheduleReviewRequestNotification(
        userId,
        orderNumber,
        orderId
      );

      logger.info('Order delivered event processed successfully', {
        eventId: event.id,
        orderId,
        userId
      });

    } catch (error) {
      logger.error('Failed to process order delivered event', {
        eventId: event.id,
        orderId,
        userId,
        error
      });
      throw error;
    }
  }

  // Helper methods for sending notifications
  private async sendOrderConfirmationEmail(
    userId: string,
    email: string,
    orderNumber: string,
    totalAmount: number,
    currency: string,
    items: any[],
    shippingAddress?: any
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('order-confirmation-email');
      if (!template) {
        logger.warn('Order confirmation email template not found');
        return;
      }

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'email',
        templateId: template.id,
        recipient: { email },
        data: {
          orderNumber,
          totalAmount,
          currency,
          items,
          shippingAddress,
          orderDate: new Date().toISOString()
        },
        priority: 'high',
        scheduledFor: new Date()
      });

      await this.queueManager.addEmailJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { email },
        data: {
          orderNumber,
          totalAmount,
          currency,
          items,
          shippingAddress,
          orderDate: new Date().toISOString()
        },
        priority: 'high'
      });

    } catch (error) {
      logger.error('Failed to send order confirmation email', {
        userId,
        orderNumber,
        error
      });
    }
  }

  private async sendOrderConfirmationSms(
    userId: string,
    phone: string,
    orderNumber: string,
    totalAmount: number,
    currency: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('order-confirmation-sms');
      if (!template) {
        logger.warn('Order confirmation SMS template not found');
        return;
      }

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'sms',
        templateId: template.id,
        recipient: { phone },
        data: {
          orderNumber,
          totalAmount,
          currency
        },
        priority: 'high',
        scheduledFor: new Date()
      });

      await this.queueManager.addSmsJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { phone },
        data: {
          orderNumber,
          totalAmount,
          currency
        },
        priority: 'high'
      });

    } catch (error) {
      logger.error('Failed to send order confirmation SMS', {
        userId,
        orderNumber,
        error
      });
    }
  }

  private async sendOrderConfirmationPush(
    userId: string,
    orderNumber: string,
    totalAmount: number,
    currency: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('order-confirmation-push');
      if (!template) {
        logger.warn('Order confirmation push template not found');
        return;
      }

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'push',
        templateId: template.id,
        recipient: { userId },
        data: {
          orderNumber,
          totalAmount,
          currency
        },
        priority: 'high',
        scheduledFor: new Date()
      });

      await this.queueManager.addPushJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { userId },
        data: {
          orderNumber,
          totalAmount,
          currency
        },
        priority: 'high'
      });

    } catch (error) {
      logger.error('Failed to send order confirmation push', {
        userId,
        orderNumber,
        error
      });
    }
  }

  private async sendOrderConfirmationInApp(
    userId: string,
    orderNumber: string,
    totalAmount: number,
    currency: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('order-confirmation-inapp');
      if (!template) {
        logger.warn('Order confirmation in-app template not found');
        return;
      }

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'inApp',
        templateId: template.id,
        recipient: { userId },
        data: {
          orderNumber,
          totalAmount,
          currency
        },
        priority: 'normal',
        scheduledFor: new Date()
      });

      await this.queueManager.addInAppJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { userId },
        data: {
          orderNumber,
          totalAmount,
          currency
        },
        priority: 'normal'
      });

    } catch (error) {
      logger.error('Failed to send order confirmation in-app', {
        userId,
        orderNumber,
        error
      });
    }
  }

  private async sendOrderShippedNotifications(
    userPrefs: any,
    orderNumber: string,
    trackingNumber: string,
    carrier: string,
    estimatedDelivery: Date,
    shippingAddress: any
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      orderNumber,
      trackingNumber,
      carrier,
      estimatedDelivery: estimatedDelivery.toISOString(),
      shippingAddress
    };

    // Send email notification
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      const template = await this.templateService.getBySlug('order-shipped-email');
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
      }
    }

    // Send SMS notification
    if (userPrefs.channels.sms.enabled && userPrefs.phone) {
      const template = await this.templateService.getBySlug('order-shipped-sms');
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
      }
    }

    // Send push notification
    if (userPrefs.channels.push.enabled) {
      const template = await this.templateService.getBySlug('order-shipped-push');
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
      }
    }
  }

  private async sendOrderDeliveredNotifications(
    userPrefs: any,
    orderNumber: string,
    deliveredAt: Date,
    signedBy?: string
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      orderNumber,
      deliveredAt: deliveredAt.toISOString(),
      signedBy
    };

    // Send email notification
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      const template = await this.templateService.getBySlug('order-delivered-email');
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
      }
    }

    // Send push notification
    if (userPrefs.channels.push.enabled) {
      const template = await this.templateService.getBySlug('order-delivered-push');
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
      }
    }
  }

  private async sendOrderCancelledNotifications(
    userPrefs: any,
    orderNumber: string,
    reason: string,
    refundAmount?: number,
    cancelledAt?: Date
  ): Promise<void> {
    const userId = userPrefs.userId;
    const data = {
      orderNumber,
      reason,
      refundAmount,
      cancelledAt: cancelledAt?.toISOString()
    };

    // Send email notification
    if (userPrefs.channels.email.enabled && userPrefs.email) {
      const template = await this.templateService.getBySlug('order-cancelled-email');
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
      }
    }
  }

  private async scheduleReviewRequestNotification(
    userId: string,
    orderNumber: string,
    orderId: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('review-request-email');
      if (!template) {
        logger.warn('Review request email template not found');
        return;
      }

      // Schedule for 3 days after delivery
      const scheduledFor = new Date();
      scheduledFor.setDate(scheduledFor.getDate() + 3);

      const notification = await this.notificationService.create({
        userId,
        type: 'marketing',
        channel: 'email',
        templateId: template.id,
        recipient: { userId },
        data: {
          orderNumber,
          orderId,
          reviewUrl: `${process.env.FRONTEND_URL}/orders/${orderId}/review`
        },
        priority: 'low',
        scheduledFor
      });

      await this.queueManager.addScheduledJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        scheduledFor,
        data: {
          orderNumber,
          orderId,
          reviewUrl: `${process.env.FRONTEND_URL}/orders/${orderId}/review`
        }
      });

      logger.info('Review request notification scheduled', {
        userId,
        orderNumber,
        scheduledFor
      });

    } catch (error) {
      logger.error('Failed to schedule review request notification', {
        userId,
        orderNumber,
        error
      });
    }
  }

  private async sendOrderConfirmedNotifications(userPrefs: any, orderNumber: string): Promise<void> {
    // Implementation for order confirmed notifications
  }

  private async sendOrderProcessingNotifications(userPrefs: any, orderNumber: string): Promise<void> {
    // Implementation for order processing notifications
  }

  private async sendOrderRefundedNotifications(userPrefs: any, orderNumber: string): Promise<void> {
    // Implementation for order refunded notifications
  }
}