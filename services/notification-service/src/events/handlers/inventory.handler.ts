import { 
  EventHandler, 
  InventoryLowStockEvent, 
  InventoryOutOfStockEvent
} from '../types';
import { logger } from '@/utils/logger';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class InventoryEventHandler implements EventHandler {
  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {}

  async handle(event: InventoryLowStockEvent | InventoryOutOfStockEvent): Promise<void> {
    try {
      switch (event.type) {
        case 'inventory.low_stock':
          await this.handleLowStock(event as InventoryLowStockEvent);
          break;
        case 'inventory.out_of_stock':
          await this.handleOutOfStock(event as InventoryOutOfStockEvent);
          break;
        default:
          logger.warn('Unknown inventory event type', { eventType: event.type });
      }
    } catch (error) {
      logger.error('Failed to handle inventory event', {
        eventId: event.id,
        eventType: event.type,
        error
      });
      throw error;
    }
  }

  private async handleLowStock(event: InventoryLowStockEvent): Promise<void> {
    const { 
      productId, 
      productName, 
      sku, 
      currentStock, 
      threshold, 
      category,
      supplierId 
    } = event.data;

    logger.info('Processing low stock event', {
      eventId: event.id,
      productId,
      productName,
      currentStock,
      threshold
    });

    try {
      // Notify admin users about low stock
      await this.notifyAdminUsers(
        'low-stock',
        {
          productId,
          productName,
          sku,
          currentStock,
          threshold,
          category,
          supplierId,
          alertDate: new Date().toISOString(),
          severity: 'warning'
        }
      );

      // Notify customers who have this item in their wishlist
      await this.notifyWishlistUsers(
        productId,
        'low-stock-customer',
        {
          productId,
          productName,
          sku,
          currentStock,
          category,
          alertDate: new Date().toISOString(),
          productUrl: `${process.env.FRONTEND_URL}/products/${productId}`
        }
      );

      logger.info('Low stock event handled successfully', {
        eventId: event.id,
        productId
      });

    } catch (error) {
      logger.error('Failed to process low stock event', {
        eventId: event.id,
        productId,
        error
      });
      throw error;
    }
  }

  private async handleOutOfStock(event: InventoryOutOfStockEvent): Promise<void> {
    const { 
      productId, 
      productName, 
      sku, 
      category,
      supplierId,
      estimatedRestockDate 
    } = event.data;

    logger.info('Processing out of stock event', {
      eventId: event.id,
      productId,
      productName,
      estimatedRestockDate
    });

    try {
      // Notify admin users about out of stock
      await this.notifyAdminUsers(
        'out-of-stock',
        {
          productId,
          productName,
          sku,
          category,
          supplierId,
          estimatedRestockDate,
          alertDate: new Date().toISOString(),
          severity: 'critical'
        }
      );

      // Notify customers who have this item in their wishlist
      await this.notifyWishlistUsers(
        productId,
        'out-of-stock-customer',
        {
          productId,
          productName,
          sku,
          category,
          estimatedRestockDate,
          alertDate: new Date().toISOString(),
          productUrl: `${process.env.FRONTEND_URL}/products/${productId}`,
          notifyWhenAvailableUrl: `${process.env.FRONTEND_URL}/products/${productId}/notify`
        }
      );

      // Schedule restock notifications if estimated date is available
      if (estimatedRestockDate) {
        await this.scheduleRestockNotifications(
          productId,
          productName,
          sku,
          estimatedRestockDate
        );
      }

      logger.info('Out of stock event handled successfully', {
        eventId: event.id,
        productId
      });

    } catch (error) {
      logger.error('Failed to process out of stock event', {
        eventId: event.id,
        productId,
        error
      });
      throw error;
    }
  }

  private async notifyAdminUsers(
    templateSlug: string,
    data: any
  ): Promise<void> {
    try {
      // Get admin users (this would typically come from a user service)
      const adminUsers = await this.getAdminUsers();
      
      for (const adminUser of adminUsers) {
        const userPrefs = await this.userPreferencesModel.findByUserId(adminUser.id);
        if (!userPrefs) continue;

        // Send email notification to admin
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-admin-email`);
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'system',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority: data.severity === 'critical' ? 'high' : 'normal',
                scheduledFor: new Date()
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId: adminUser.id,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority: data.severity === 'critical' ? 'high' : 'normal'
              });

              logger.info('Admin inventory alert email queued', {
                userId: adminUser.id,
                productId: data.productId,
                notificationId: notification.id,
                templateSlug
              });
            }
          } catch (error) {
            logger.error('Failed to send admin inventory alert email', {
              userId: adminUser.id,
              productId: data.productId,
              error
            });
          }
        }

        // Send in-app notification to admin
        if (userPrefs.channels.inApp.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-admin-inapp`);
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'system',
                channel: 'inApp',
                templateId: template.id,
                recipient: { userId: adminUser.id },
                data,
                priority: data.severity === 'critical' ? 'high' : 'normal',
                scheduledFor: new Date()
              });

              await this.queueManager.addInAppJob({
                notificationId: notification.id,
                userId: adminUser.id,
                templateId: template.id,
                recipient: { userId: adminUser.id },
                data,
                priority: data.severity === 'critical' ? 'high' : 'normal'
              });

              logger.info('Admin inventory alert in-app notification queued', {
                userId: adminUser.id,
                productId: data.productId,
                notificationId: notification.id,
                templateSlug
              });
            }
          } catch (error) {
            logger.error('Failed to send admin inventory alert in-app', {
              userId: adminUser.id,
              productId: data.productId,
              error
            });
          }
        }

        // Send SMS for critical alerts
        if (data.severity === 'critical' && userPrefs.channels.sms.enabled && userPrefs.phone) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-admin-sms`);
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'system',
                channel: 'sms',
                templateId: template.id,
                recipient: { phone: userPrefs.phone },
                data,
                priority: 'high',
                scheduledFor: new Date()
              });

              await this.queueManager.addSmsJob({
                notificationId: notification.id,
                userId: adminUser.id,
                templateId: template.id,
                recipient: { phone: userPrefs.phone },
                data,
                priority: 'high'
              });

              logger.info('Admin inventory alert SMS queued', {
                userId: adminUser.id,
                productId: data.productId,
                notificationId: notification.id,
                templateSlug
              });
            }
          } catch (error) {
            logger.error('Failed to send admin inventory alert SMS', {
              userId: adminUser.id,
              productId: data.productId,
              error
            });
          }
        }
      }
    } catch (error) {
      logger.error('Failed to notify admin users', {
        templateSlug,
        productId: data.productId,
        error
      });
    }
  }

  private async notifyWishlistUsers(
    productId: string,
    templateSlug: string,
    data: any
  ): Promise<void> {
    try {
      // Get users who have this product in their wishlist
      const wishlistUsers = await this.getWishlistUsers(productId);
      
      for (const userId of wishlistUsers) {
        const userPrefs = await this.userPreferencesModel.findByUserId(userId);
        if (!userPrefs) continue;

        // Check if user wants inventory notifications
        if (!userPrefs.categories.inventory) continue;

        // Send email notification
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-email`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'promotional',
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

              logger.info('Customer inventory alert email queued', {
                userId,
                productId,
                notificationId: notification.id,
                templateSlug
              });
            }
          } catch (error) {
            logger.error('Failed to send customer inventory alert email', {
              userId,
              productId,
              error
            });
          }
        }

        // Send push notification
        if (userPrefs.channels.push.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-push`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'promotional',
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

              logger.info('Customer inventory alert push notification queued', {
                userId,
                productId,
                notificationId: notification.id,
                templateSlug
              });
            }
          } catch (error) {
            logger.error('Failed to send customer inventory alert push', {
              userId,
              productId,
              error
            });
          }
        }

        // Send in-app notification
        if (userPrefs.channels.inApp.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-inapp`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'promotional',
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

              logger.info('Customer inventory alert in-app notification queued', {
                userId,
                productId,
                notificationId: notification.id,
                templateSlug
              });
            }
          } catch (error) {
            logger.error('Failed to send customer inventory alert in-app', {
              userId,
              productId,
              error
            });
          }
        }
      }
    } catch (error) {
      logger.error('Failed to notify wishlist users', {
        productId,
        templateSlug,
        error
      });
    }
  }

  private async scheduleRestockNotifications(
    productId: string,
    productName: string,
    sku: string,
    estimatedRestockDate: string
  ): Promise<void> {
    try {
      const restockDate = new Date(estimatedRestockDate);
      const now = new Date();
      
      // Schedule notification for 1 day before restock
      const oneDayBefore = new Date(restockDate.getTime() - 24 * 60 * 60 * 1000);
      if (oneDayBefore > now) {
        await this.scheduleRestockReminder(
          productId,
          productName,
          sku,
          oneDayBefore,
          'restock-reminder-1day'
        );
      }

      // Schedule notification on restock day
      if (restockDate > now) {
        await this.scheduleRestockReminder(
          productId,
          productName,
          sku,
          restockDate,
          'restock-available'
        );
      }

      logger.info('Restock notifications scheduled', {
        productId,
        estimatedRestockDate,
        oneDayBefore: oneDayBefore.toISOString(),
        restockDate: restockDate.toISOString()
      });

    } catch (error) {
      logger.error('Failed to schedule restock notifications', {
        productId,
        estimatedRestockDate,
        error
      });
    }
  }

  private async scheduleRestockReminder(
    productId: string,
    productName: string,
    sku: string,
    scheduledFor: Date,
    templateSlug: string
  ): Promise<void> {
    try {
      const wishlistUsers = await this.getWishlistUsers(productId);
      
      for (const userId of wishlistUsers) {
        const userPrefs = await this.userPreferencesModel.findByUserId(userId);
        if (!userPrefs || !userPrefs.categories.inventory) continue;

        const data = {
          productId,
          productName,
          sku,
          restockDate: scheduledFor.toISOString(),
          productUrl: `${process.env.FRONTEND_URL}/products/${productId}`
        };

        // Schedule email notification
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-email`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'promotional',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority: 'normal',
                scheduledFor
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority: 'normal',
                delay: scheduledFor.getTime() - Date.now()
              });

              logger.info('Restock reminder email scheduled', {
                userId,
                productId,
                notificationId: notification.id,
                scheduledFor: scheduledFor.toISOString()
              });
            }
          } catch (error) {
            logger.error('Failed to schedule restock reminder email', {
              userId,
              productId,
              error
            });
          }
        }

        // Schedule push notification
        if (userPrefs.channels.push.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templateSlug}-push`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'promotional',
                channel: 'push',
                templateId: template.id,
                recipient: { userId },
                data,
                priority: 'normal',
                scheduledFor
              });

              await this.queueManager.addPushJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { userId },
                data,
                priority: 'normal',
                delay: scheduledFor.getTime() - Date.now()
              });

              logger.info('Restock reminder push notification scheduled', {
                userId,
                productId,
                notificationId: notification.id,
                scheduledFor: scheduledFor.toISOString()
              });
            }
          } catch (error) {
            logger.error('Failed to schedule restock reminder push', {
              userId,
              productId,
              error
            });
          }
        }
      }
    } catch (error) {
      logger.error('Failed to schedule restock reminder', {
        productId,
        templateSlug,
        error
      });
    }
  }

  private async getAdminUsers(): Promise<Array<{ id: string; email: string; phone?: string }>> {
    // This would typically call a user service to get admin users
    // For now, return mock data or implement based on your user service
    try {
      // Mock implementation - replace with actual user service call
      return [
        { id: 'admin-1', email: 'admin@example.com', phone: '+1234567890' },
        { id: 'admin-2', email: 'inventory@example.com' }
      ];
    } catch (error) {
      logger.error('Failed to get admin users', { error });
      return [];
    }
  }

  private async getWishlistUsers(productId: string): Promise<string[]> {
    // This would typically call a wishlist service to get users who have this product
    // For now, return mock data or implement based on your wishlist service
    try {
      // Mock implementation - replace with actual wishlist service call
      return ['user-1', 'user-2', 'user-3'];
    } catch (error) {
      logger.error('Failed to get wishlist users', { productId, error });
      return [];
    }
  }
}