import { 
  EventHandler, 
  SystemMaintenanceEvent, 
  SystemErrorEvent
} from '../types';
import { logger } from '@/utils/logger';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class SystemEventHandler implements EventHandler {
  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {}

  async handle(event: SystemMaintenanceEvent | SystemErrorEvent): Promise<void> {
    try {
      switch (event.type) {
        case 'system.maintenance':
          await this.handleSystemMaintenance(event as SystemMaintenanceEvent);
          break;
        case 'system.error':
          await this.handleSystemError(event as SystemErrorEvent);
          break;
        default:
          logger.warn('Unknown system event type', { eventType: event.type });
      }
    } catch (error) {
      logger.error('Failed to handle system event', {
        eventId: event.id,
        eventType: event.type,
        error
      });
      throw error;
    }
  }

  private async handleSystemMaintenance(event: SystemMaintenanceEvent): Promise<void> {
    const { 
      maintenanceType, 
      startTime, 
      endTime, 
      description, 
      affectedServices, 
      severity,
      notifyUsers 
    } = event.data;

    logger.info('Processing system maintenance event', {
      eventId: event.id,
      maintenanceType,
      startTime,
      endTime,
      severity
    });

    try {
      // Always notify admin users
      await this.notifyAdminUsers('maintenance', {
        maintenanceType,
        startTime,
        endTime,
        description,
        affectedServices,
        severity,
        eventDate: new Date().toISOString()
      });

      // Notify users if specified
      if (notifyUsers) {
        await this.notifyAllUsers('maintenance', {
          maintenanceType,
          startTime,
          endTime,
          description,
          affectedServices,
          severity,
          eventDate: new Date().toISOString()
        });
      }

      // Schedule maintenance reminders
      await this.scheduleMaintenanceReminders(
        maintenanceType,
        startTime,
        endTime,
        description,
        affectedServices,
        severity
      );

      logger.info('System maintenance event handled successfully', {
        eventId: event.id,
        maintenanceType,
        severity
      });

    } catch (error) {
      logger.error('Failed to process system maintenance event', {
        eventId: event.id,
        maintenanceType,
        error
      });
      throw error;
    }
  }

  private async handleSystemError(event: SystemErrorEvent): Promise<void> {
    const { 
      errorType, 
      severity, 
      service, 
      description, 
      stackTrace, 
      affectedUsers,
      resolution 
    } = event.data;

    logger.info('Processing system error event', {
      eventId: event.id,
      errorType,
      severity,
      service,
      affectedUsers
    });

    try {
      // Always notify admin users for system errors
      await this.notifyAdminUsers('error', {
        errorType,
        severity,
        service,
        description,
        stackTrace,
        affectedUsers,
        resolution,
        errorDate: new Date().toISOString()
      });

      // Notify affected users for critical errors
      if (severity === 'critical' && affectedUsers && affectedUsers.length > 0) {
        await this.notifyAffectedUsers(affectedUsers, {
          errorType,
          severity,
          service,
          description,
          resolution,
          errorDate: new Date().toISOString()
        });
      }

      // For widespread critical errors, notify all users
      if (severity === 'critical' && (!affectedUsers || affectedUsers.length === 0)) {
        await this.notifyAllUsers('error', {
          errorType,
          severity,
          service,
          description,
          resolution,
          errorDate: new Date().toISOString()
        });
      }

      logger.info('System error event handled successfully', {
        eventId: event.id,
        errorType,
        severity,
        service
      });

    } catch (error) {
      logger.error('Failed to process system error event', {
        eventId: event.id,
        errorType,
        service,
        error
      });
      throw error;
    }
  }

  private async notifyAdminUsers(
    eventType: 'maintenance' | 'error',
    data: any
  ): Promise<void> {
    try {
      const adminUsers = await this.getAdminUsers();
      
      for (const adminUser of adminUsers) {
        const userPrefs = await this.userPreferencesModel.findByUserId(adminUser.id);
        if (!userPrefs) continue;

        const priority = data.severity === 'critical' ? 'high' : 'normal';
        const templatePrefix = `system-${eventType}`;

        // Send email notification
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug(`${templatePrefix}-admin-email`);
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'system',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data: {
                  ...data,
                  adminUrl: `${process.env.ADMIN_URL}/system/${eventType}s`
                },
                priority,
                scheduledFor: new Date()
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId: adminUser.id,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data: {
                  ...data,
                  adminUrl: `${process.env.ADMIN_URL}/system/${eventType}s`
                },
                priority
              });

              logger.info(`Admin system ${eventType} email notification queued`, {
                userId: adminUser.id,
                eventType: data.maintenanceType || data.errorType,
                severity: data.severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error(`Failed to send admin system ${eventType} email`, {
              userId: adminUser.id,
              eventType: data.maintenanceType || data.errorType,
              error
            });
          }
        }

        // Send SMS for critical events
        if (data.severity === 'critical' && userPrefs.channels.sms.enabled && userPrefs.phone) {
          try {
            const template = await this.templateService.getBySlug(`${templatePrefix}-admin-sms`);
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

              logger.info(`Admin system ${eventType} SMS notification queued`, {
                userId: adminUser.id,
                eventType: data.maintenanceType || data.errorType,
                severity: data.severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error(`Failed to send admin system ${eventType} SMS`, {
              userId: adminUser.id,
              eventType: data.maintenanceType || data.errorType,
              error
            });
          }
        }

        // Send in-app notification
        if (userPrefs.channels.inApp.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templatePrefix}-admin-inapp`);
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'system',
                channel: 'inApp',
                templateId: template.id,
                recipient: { userId: adminUser.id },
                data,
                priority,
                scheduledFor: new Date()
              });

              await this.queueManager.addInAppJob({
                notificationId: notification.id,
                userId: adminUser.id,
                templateId: template.id,
                recipient: { userId: adminUser.id },
                data,
                priority
              });

              logger.info(`Admin system ${eventType} in-app notification queued`, {
                userId: adminUser.id,
                eventType: data.maintenanceType || data.errorType,
                severity: data.severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error(`Failed to send admin system ${eventType} in-app`, {
              userId: adminUser.id,
              eventType: data.maintenanceType || data.errorType,
              error
            });
          }
        }
      }

    } catch (error) {
      logger.error(`Failed to notify admin users for system ${eventType}`, {
        eventType: data.maintenanceType || data.errorType,
        error
      });
    }
  }

  private async notifyAllUsers(
    eventType: 'maintenance' | 'error',
    data: any
  ): Promise<void> {
    try {
      // Get all active users (this would typically be paginated)
      const users = await this.getAllActiveUsers();
      const templatePrefix = `system-${eventType}`;
      const priority = data.severity === 'critical' ? 'high' : 'normal';

      for (const userId of users) {
        const userPrefs = await this.userPreferencesModel.findByUserId(userId);
        if (!userPrefs || !userPrefs.categories.system) continue;

        // Send email notification
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug(`${templatePrefix}-user-email`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data: {
                  ...data,
                  statusUrl: `${process.env.FRONTEND_URL}/status`
                },
                priority,
                scheduledFor: new Date()
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data: {
                  ...data,
                  statusUrl: `${process.env.FRONTEND_URL}/status`
                },
                priority
              });

              logger.info(`User system ${eventType} email notification queued`, {
                userId,
                eventType: data.maintenanceType || data.errorType,
                severity: data.severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error(`Failed to send user system ${eventType} email`, {
              userId,
              eventType: data.maintenanceType || data.errorType,
              error
            });
          }
        }

        // Send push notification for critical events
        if (data.severity === 'critical' && userPrefs.channels.push.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templatePrefix}-user-push`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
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

              logger.info(`User system ${eventType} push notification queued`, {
                userId,
                eventType: data.maintenanceType || data.errorType,
                severity: data.severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error(`Failed to send user system ${eventType} push`, {
              userId,
              eventType: data.maintenanceType || data.errorType,
              error
            });
          }
        }

        // Send in-app notification
        if (userPrefs.channels.inApp.enabled) {
          try {
            const template = await this.templateService.getBySlug(`${templatePrefix}-user-inapp`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
                channel: 'inApp',
                templateId: template.id,
                recipient: { userId },
                data,
                priority,
                scheduledFor: new Date()
              });

              await this.queueManager.addInAppJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { userId },
                data,
                priority
              });

              logger.info(`User system ${eventType} in-app notification queued`, {
                userId,
                eventType: data.maintenanceType || data.errorType,
                severity: data.severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error(`Failed to send user system ${eventType} in-app`, {
              userId,
              eventType: data.maintenanceType || data.errorType,
              error
            });
          }
        }
      }

    } catch (error) {
      logger.error(`Failed to notify all users for system ${eventType}`, {
        eventType: data.maintenanceType || data.errorType,
        error
      });
    }
  }

  private async notifyAffectedUsers(
    affectedUserIds: string[],
    data: any
  ): Promise<void> {
    try {
      for (const userId of affectedUserIds) {
        const userPrefs = await this.userPreferencesModel.findByUserId(userId);
        if (!userPrefs) continue;

        // Send email notification
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug('system-error-affected-email');
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data: {
                  ...data,
                  supportUrl: `${process.env.FRONTEND_URL}/support`
                },
                priority: 'high',
                scheduledFor: new Date()
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data: {
                  ...data,
                  supportUrl: `${process.env.FRONTEND_URL}/support`
                },
                priority: 'high'
              });

              logger.info('Affected user system error email notification queued', {
                userId,
                errorType: data.errorType,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send affected user system error email', {
              userId,
              errorType: data.errorType,
              error
            });
          }
        }

        // Send in-app notification
        if (userPrefs.channels.inApp.enabled) {
          try {
            const template = await this.templateService.getBySlug('system-error-affected-inapp');
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
                channel: 'inApp',
                templateId: template.id,
                recipient: { userId },
                data,
                priority: 'high',
                scheduledFor: new Date()
              });

              await this.queueManager.addInAppJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { userId },
                data,
                priority: 'high'
              });

              logger.info('Affected user system error in-app notification queued', {
                userId,
                errorType: data.errorType,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send affected user system error in-app', {
              userId,
              errorType: data.errorType,
              error
            });
          }
        }
      }

    } catch (error) {
      logger.error('Failed to notify affected users', {
        affectedUserIds,
        errorType: data.errorType,
        error
      });
    }
  }

  private async scheduleMaintenanceReminders(
    maintenanceType: string,
    startTime: string,
    endTime: string,
    description: string,
    affectedServices: string[],
    severity: 'low' | 'medium' | 'high' | 'critical'
  ): Promise<void> {
    try {
      const maintenanceStart = new Date(startTime);
      const now = new Date();

      // Schedule reminder 24 hours before maintenance
      const oneDayBefore = new Date(maintenanceStart.getTime() - 24 * 60 * 60 * 1000);
      if (oneDayBefore > now) {
        await this.scheduleMaintenanceReminder(
          maintenanceType,
          startTime,
          endTime,
          description,
          affectedServices,
          severity,
          oneDayBefore,
          '24-hour'
        );
      }

      // Schedule reminder 1 hour before maintenance
      const oneHourBefore = new Date(maintenanceStart.getTime() - 60 * 60 * 1000);
      if (oneHourBefore > now) {
        await this.scheduleMaintenanceReminder(
          maintenanceType,
          startTime,
          endTime,
          description,
          affectedServices,
          severity,
          oneHourBefore,
          '1-hour'
        );
      }

      logger.info('Maintenance reminders scheduled', {
        maintenanceType,
        startTime,
        oneDayBefore: oneDayBefore.toISOString(),
        oneHourBefore: oneHourBefore.toISOString()
      });

    } catch (error) {
      logger.error('Failed to schedule maintenance reminders', {
        maintenanceType,
        startTime,
        error
      });
    }
  }

  private async scheduleMaintenanceReminder(
    maintenanceType: string,
    startTime: string,
    endTime: string,
    description: string,
    affectedServices: string[],
    severity: 'low' | 'medium' | 'high' | 'critical',
    scheduledFor: Date,
    reminderType: '24-hour' | '1-hour'
  ): Promise<void> {
    try {
      const users = await this.getAllActiveUsers();
      
      for (const userId of users) {
        const userPrefs = await this.userPreferencesModel.findByUserId(userId);
        if (!userPrefs || !userPrefs.categories.system) continue;

        const data = {
          maintenanceType,
          startTime,
          endTime,
          description,
          affectedServices,
          severity,
          reminderType,
          statusUrl: `${process.env.FRONTEND_URL}/status`
        };

        // Schedule email reminder
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug(`maintenance-reminder-${reminderType}-email`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority: severity === 'critical' ? 'high' : 'normal',
                scheduledFor
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority: severity === 'critical' ? 'high' : 'normal',
                delay: scheduledFor.getTime() - Date.now()
              });

              logger.info(`Maintenance ${reminderType} reminder email scheduled`, {
                userId,
                maintenanceType,
                notificationId: notification.id,
                scheduledFor: scheduledFor.toISOString()
              });
            }
          } catch (error) {
            logger.error(`Failed to schedule maintenance ${reminderType} reminder email`, {
              userId,
              maintenanceType,
              error
            });
          }
        }

        // Schedule push reminder for critical maintenance
        if (severity === 'critical' && userPrefs.channels.push.enabled) {
          try {
            const template = await this.templateService.getBySlug(`maintenance-reminder-${reminderType}-push`);
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'system',
                channel: 'push',
                templateId: template.id,
                recipient: { userId },
                data,
                priority: 'high',
                scheduledFor
              });

              await this.queueManager.addPushJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { userId },
                data,
                priority: 'high',
                delay: scheduledFor.getTime() - Date.now()
              });

              logger.info(`Maintenance ${reminderType} reminder push scheduled`, {
                userId,
                maintenanceType,
                notificationId: notification.id,
                scheduledFor: scheduledFor.toISOString()
              });
            }
          } catch (error) {
            logger.error(`Failed to schedule maintenance ${reminderType} reminder push`, {
              userId,
              maintenanceType,
              error
            });
          }
        }
      }

    } catch (error) {
      logger.error(`Failed to schedule maintenance ${reminderType} reminder`, {
        maintenanceType,
        error
      });
    }
  }

  private async getAdminUsers(): Promise<Array<{ id: string; email: string; phone?: string }>> {
    // This would typically call a user service to get admin users
    try {
      // Mock implementation - replace with actual user service call
      return [
        { id: 'admin-1', email: 'admin@example.com', phone: '+1234567890' },
        { id: 'system-admin', email: 'system@example.com', phone: '+1234567891' }
      ];
    } catch (error) {
      logger.error('Failed to get admin users', { error });
      return [];
    }
  }

  private async getAllActiveUsers(): Promise<string[]> {
    // This would typically call a user service to get all active users
    try {
      // Mock implementation - replace with actual user service call
      return ['user-1', 'user-2', 'user-3', 'user-4', 'user-5'];
    } catch (error) {
      logger.error('Failed to get all active users', { error });
      return [];
    }
  }
}