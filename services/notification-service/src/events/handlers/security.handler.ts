import { 
  EventHandler, 
  SecurityAlertEvent, 
  SecurityPasswordResetRequestedEvent
} from '../types';
import { logger } from '@/utils/logger';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class SecurityEventHandler implements EventHandler {
  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {}

  async handle(event: SecurityAlertEvent | SecurityPasswordResetRequestedEvent): Promise<void> {
    try {
      switch (event.type) {
        case 'security.alert':
          await this.handleSecurityAlert(event as SecurityAlertEvent);
          break;
        case 'security.password_reset_requested':
          await this.handlePasswordResetRequested(event as SecurityPasswordResetRequestedEvent);
          break;
        default:
          logger.warn('Unknown security event type', { eventType: event.type });
      }
    } catch (error) {
      logger.error('Failed to handle security event', {
        eventId: event.id,
        eventType: event.type,
        error
      });
      throw error;
    }
  }

  private async handleSecurityAlert(event: SecurityAlertEvent): Promise<void> {
    const { 
      userId, 
      alertType, 
      severity, 
      description, 
      ipAddress, 
      userAgent, 
      location,
      actionRequired 
    } = event.data;

    logger.info('Processing security alert event', {
      eventId: event.id,
      userId,
      alertType,
      severity,
      ipAddress
    });

    try {
      if (userId) {
        // Send alert to specific user
        await this.sendUserSecurityAlert(
          userId,
          alertType,
          severity,
          description,
          ipAddress,
          userAgent,
          location,
          actionRequired
        );
      } else {
        // Send alert to admin users
        await this.sendAdminSecurityAlert(
          alertType,
          severity,
          description,
          ipAddress,
          userAgent,
          location,
          actionRequired
        );
      }

      logger.info('Security alert event handled successfully', {
        eventId: event.id,
        userId,
        alertType,
        severity
      });

    } catch (error) {
      logger.error('Failed to process security alert event', {
        eventId: event.id,
        userId,
        alertType,
        error
      });
      throw error;
    }
  }

  private async handlePasswordResetRequested(event: SecurityPasswordResetRequestedEvent): Promise<void> {
    const { 
      userId, 
      email, 
      resetToken, 
      expiresAt, 
      ipAddress, 
      userAgent 
    } = event.data;

    logger.info('Processing password reset requested event', {
      eventId: event.id,
      userId,
      email,
      ipAddress
    });

    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found for password reset', { userId });
        return;
      }

      await this.sendPasswordResetNotifications(
        userId,
        email,
        resetToken,
        expiresAt,
        ipAddress,
        userAgent,
        userPrefs
      );

      logger.info('Password reset requested event handled successfully', {
        eventId: event.id,
        userId,
        email
      });

    } catch (error) {
      logger.error('Failed to process password reset requested event', {
        eventId: event.id,
        userId,
        email,
        error
      });
      throw error;
    }
  }

  private async sendUserSecurityAlert(
    userId: string,
    alertType: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    description: string,
    ipAddress?: string,
    userAgent?: string,
    location?: string,
    actionRequired?: boolean
  ): Promise<void> {
    try {
      const userPrefs = await this.userPreferencesModel.findByUserId(userId);
      if (!userPrefs) {
        logger.warn('User preferences not found for security alert', { userId });
        return;
      }

      const data = {
        alertType,
        severity,
        description,
        ipAddress,
        userAgent,
        location,
        actionRequired,
        alertDate: new Date().toISOString(),
        securityUrl: `${process.env.FRONTEND_URL}/account/security`
      };

      const priority = severity === 'critical' || severity === 'high' ? 'high' : 'normal';

      // Send email notification (always for security alerts)
      if (userPrefs.email) {
        try {
          const template = await this.templateService.getBySlug('security-alert-email');
          if (template) {
            const notification = await this.notificationService.create({
              userId,
              type: 'security',
              channel: 'email',
              templateId: template.id,
              recipient: { email: userPrefs.email },
              data,
              priority,
              scheduledFor: new Date()
            });

            await this.queueManager.addEmailJob({
              notificationId: notification.id,
              userId,
              templateId: template.id,
              recipient: { email: userPrefs.email },
              data,
              priority
            });

            logger.info('Security alert email notification queued', {
              userId,
              alertType,
              severity,
              notificationId: notification.id
            });
          }
        } catch (error) {
          logger.error('Failed to send security alert email', {
            userId,
            alertType,
            error
          });
        }
      }

      // Send SMS for high/critical alerts
      if ((severity === 'high' || severity === 'critical') && 
          userPrefs.channels.sms.enabled && userPrefs.phone) {
        try {
          const template = await this.templateService.getBySlug('security-alert-sms');
          if (template) {
            const notification = await this.notificationService.create({
              userId,
              type: 'security',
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

            logger.info('Security alert SMS notification queued', {
              userId,
              alertType,
              severity,
              notificationId: notification.id
            });
          }
        } catch (error) {
          logger.error('Failed to send security alert SMS', {
            userId,
            alertType,
            error
          });
        }
      }

      // Send push notification
      if (userPrefs.channels.push.enabled) {
        try {
          const template = await this.templateService.getBySlug('security-alert-push');
          if (template) {
            const notification = await this.notificationService.create({
              userId,
              type: 'security',
              channel: 'push',
              templateId: template.id,
              recipient: { userId },
              data,
              priority,
              scheduledFor: new Date()
            });

            await this.queueManager.addPushJob({
              notificationId: notification.id,
              userId,
              templateId: template.id,
              recipient: { userId },
              data,
              priority
            });

            logger.info('Security alert push notification queued', {
              userId,
              alertType,
              severity,
              notificationId: notification.id
            });
          }
        } catch (error) {
          logger.error('Failed to send security alert push', {
            userId,
            alertType,
            error
          });
        }
      }

      // Send in-app notification
      if (userPrefs.channels.inApp.enabled) {
        try {
          const template = await this.templateService.getBySlug('security-alert-inapp');
          if (template) {
            const notification = await this.notificationService.create({
              userId,
              type: 'security',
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

            logger.info('Security alert in-app notification queued', {
              userId,
              alertType,
              severity,
              notificationId: notification.id
            });
          }
        } catch (error) {
          logger.error('Failed to send security alert in-app', {
            userId,
            alertType,
            error
          });
        }
      }

    } catch (error) {
      logger.error('Failed to send user security alert', {
        userId,
        alertType,
        severity,
        error
      });
    }
  }

  private async sendAdminSecurityAlert(
    alertType: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    description: string,
    ipAddress?: string,
    userAgent?: string,
    location?: string,
    actionRequired?: boolean
  ): Promise<void> {
    try {
      const adminUsers = await this.getAdminUsers();
      
      for (const adminUser of adminUsers) {
        const userPrefs = await this.userPreferencesModel.findByUserId(adminUser.id);
        if (!userPrefs) continue;

        const data = {
          alertType,
          severity,
          description,
          ipAddress,
          userAgent,
          location,
          actionRequired,
          alertDate: new Date().toISOString(),
          adminUrl: `${process.env.ADMIN_URL}/security/alerts`
        };

        const priority = severity === 'critical' || severity === 'high' ? 'high' : 'normal';

        // Send email notification
        if (userPrefs.channels.email.enabled && userPrefs.email) {
          try {
            const template = await this.templateService.getBySlug('security-alert-admin-email');
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'security',
                channel: 'email',
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority,
                scheduledFor: new Date()
              });

              await this.queueManager.addEmailJob({
                notificationId: notification.id,
                userId: adminUser.id,
                templateId: template.id,
                recipient: { email: userPrefs.email },
                data,
                priority
              });

              logger.info('Admin security alert email notification queued', {
                userId: adminUser.id,
                alertType,
                severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send admin security alert email', {
              userId: adminUser.id,
              alertType,
              error
            });
          }
        }

        // Send SMS for critical alerts
        if (severity === 'critical' && userPrefs.channels.sms.enabled && userPrefs.phone) {
          try {
            const template = await this.templateService.getBySlug('security-alert-admin-sms');
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'security',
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

              logger.info('Admin security alert SMS notification queued', {
                userId: adminUser.id,
                alertType,
                severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send admin security alert SMS', {
              userId: adminUser.id,
              alertType,
              error
            });
          }
        }

        // Send in-app notification
        if (userPrefs.channels.inApp.enabled) {
          try {
            const template = await this.templateService.getBySlug('security-alert-admin-inapp');
            if (template) {
              const notification = await this.notificationService.create({
                userId: adminUser.id,
                type: 'security',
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

              logger.info('Admin security alert in-app notification queued', {
                userId: adminUser.id,
                alertType,
                severity,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send admin security alert in-app', {
              userId: adminUser.id,
              alertType,
              error
            });
          }
        }
      }

    } catch (error) {
      logger.error('Failed to send admin security alert', {
        alertType,
        severity,
        error
      });
    }
  }

  private async sendPasswordResetNotifications(
    userId: string,
    email: string,
    resetToken: string,
    expiresAt: string,
    ipAddress?: string,
    userAgent?: string,
    userPrefs?: any
  ): Promise<void> {
    try {
      const data = {
        resetToken,
        expiresAt,
        ipAddress,
        userAgent,
        resetUrl: `${process.env.FRONTEND_URL}/auth/reset-password?token=${resetToken}`,
        requestDate: new Date().toISOString(),
        expiryHours: Math.floor((new Date(expiresAt).getTime() - Date.now()) / (1000 * 60 * 60))
      };

      // Send password reset email (always required)
      try {
        const template = await this.templateService.getBySlug('password-reset-email');
        if (template) {
          const notification = await this.notificationService.create({
            userId,
            type: 'security',
            channel: 'email',
            templateId: template.id,
            recipient: { email },
            data,
            priority: 'high',
            scheduledFor: new Date()
          });

          await this.queueManager.addEmailJob({
            notificationId: notification.id,
            userId,
            templateId: template.id,
            recipient: { email },
            data,
            priority: 'high'
          });

          logger.info('Password reset email notification queued', {
            userId,
            email,
            notificationId: notification.id
          });
        }
      } catch (error) {
        logger.error('Failed to send password reset email', {
          userId,
          email,
          error
        });
      }

      // Send security notification about password reset request
      if (userPrefs) {
        const securityData = {
          ...data,
          alertType: 'password_reset_requested',
          description: 'A password reset was requested for your account'
        };

        // Send SMS if enabled
        if (userPrefs.channels.sms.enabled && userPrefs.phone) {
          try {
            const template = await this.templateService.getBySlug('password-reset-security-sms');
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'security',
                channel: 'sms',
                templateId: template.id,
                recipient: { phone: userPrefs.phone },
                data: securityData,
                priority: 'high',
                scheduledFor: new Date()
              });

              await this.queueManager.addSmsJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { phone: userPrefs.phone },
                data: securityData,
                priority: 'high'
              });

              logger.info('Password reset security SMS notification queued', {
                userId,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send password reset security SMS', {
              userId,
              error
            });
          }
        }

        // Send push notification if enabled
        if (userPrefs.channels.push.enabled) {
          try {
            const template = await this.templateService.getBySlug('password-reset-security-push');
            if (template) {
              const notification = await this.notificationService.create({
                userId,
                type: 'security',
                channel: 'push',
                templateId: template.id,
                recipient: { userId },
                data: securityData,
                priority: 'high',
                scheduledFor: new Date()
              });

              await this.queueManager.addPushJob({
                notificationId: notification.id,
                userId,
                templateId: template.id,
                recipient: { userId },
                data: securityData,
                priority: 'high'
              });

              logger.info('Password reset security push notification queued', {
                userId,
                notificationId: notification.id
              });
            }
          } catch (error) {
            logger.error('Failed to send password reset security push', {
              userId,
              error
            });
          }
        }
      }

    } catch (error) {
      logger.error('Failed to send password reset notifications', {
        userId,
        email,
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
        { id: 'security-admin', email: 'security@example.com', phone: '+1234567891' }
      ];
    } catch (error) {
      logger.error('Failed to get admin users', { error });
      return [];
    }
  }
}