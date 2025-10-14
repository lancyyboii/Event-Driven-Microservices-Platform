import { EventHandler, UserCreatedEvent, UserUpdatedEvent, UserDeletedEvent } from '../types';
import { logger } from '@/utils/logger';
import { NotificationService } from '@/services/notification.service';
import { TemplateService } from '@/services/template.service';
import { UserPreferencesModel } from '@/models/user-preferences.model';
import { QueueManager } from '@/queues';

export class UserEventHandler implements EventHandler {
  constructor(
    private notificationService: NotificationService,
    private templateService: TemplateService,
    private userPreferencesModel: UserPreferencesModel,
    private queueManager: QueueManager
  ) {}

  async handle(event: UserCreatedEvent | UserUpdatedEvent | UserDeletedEvent): Promise<void> {
    try {
      switch (event.type) {
        case 'user.created':
          await this.handleUserCreated(event as UserCreatedEvent);
          break;
        case 'user.updated':
          await this.handleUserUpdated(event as UserUpdatedEvent);
          break;
        case 'user.deleted':
          await this.handleUserDeleted(event as UserDeletedEvent);
          break;
        default:
          logger.warn('Unknown user event type', { eventType: event.type });
      }
    } catch (error) {
      logger.error('Failed to handle user event', {
        eventId: event.id,
        eventType: event.type,
        userId: event.userId,
        error
      });
      throw error;
    }
  }

  private async handleUserCreated(event: UserCreatedEvent): Promise<void> {
    const { userId, email, phone, firstName, lastName, preferences } = event.data;

    logger.info('Processing user created event', {
      eventId: event.id,
      userId,
      email
    });

    try {
      // Create user preferences record
      await this.userPreferencesModel.create({
        userId,
        email,
        phone,
        language: preferences?.language || 'en',
        timezone: preferences?.timezone || 'UTC',
        channels: {
          email: {
            enabled: preferences?.channels?.email ?? true,
            verified: false
          },
          sms: {
            enabled: preferences?.channels?.sms ?? true,
            verified: false
          },
          push: {
            enabled: preferences?.channels?.push ?? true,
            verified: false
          },
          inApp: {
            enabled: preferences?.channels?.inApp ?? true,
            verified: true
          }
        },
        categories: {
          marketing: true,
          transactional: true,
          security: true,
          system: true
        },
        devices: [],
        unsubscribeToken: this.generateUnsubscribeToken(),
        createdAt: new Date(),
        updatedAt: new Date()
      });

      // Send welcome notification
      await this.sendWelcomeNotification(userId, email, firstName);

      // Send email verification notification if email provided
      if (email) {
        await this.sendEmailVerificationNotification(userId, email, firstName);
      }

      // Send SMS verification notification if phone provided
      if (phone) {
        await this.sendSmsVerificationNotification(userId, phone, firstName);
      }

      logger.info('User created event processed successfully', {
        eventId: event.id,
        userId
      });

    } catch (error) {
      logger.error('Failed to process user created event', {
        eventId: event.id,
        userId,
        error
      });
      throw error;
    }
  }

  private async handleUserUpdated(event: UserUpdatedEvent): Promise<void> {
    const { userId, changes, previousValues } = event.data;

    logger.info('Processing user updated event', {
      eventId: event.id,
      userId,
      changes: Object.keys(changes)
    });

    try {
      // Update user preferences if relevant fields changed
      const updateData: any = {};
      
      if (changes.email) {
        updateData.email = changes.email;
        // Reset email verification status
        updateData['channels.email.verified'] = false;
      }
      
      if (changes.phone) {
        updateData.phone = changes.phone;
        // Reset SMS verification status
        updateData['channels.sms.verified'] = false;
      }

      if (changes.preferences) {
        if (changes.preferences.language) {
          updateData.language = changes.preferences.language;
        }
        if (changes.preferences.timezone) {
          updateData.timezone = changes.preferences.timezone;
        }
        if (changes.preferences.channels) {
          updateData.channels = changes.preferences.channels;
        }
      }

      if (Object.keys(updateData).length > 0) {
        updateData.updatedAt = new Date();
        await this.userPreferencesModel.updateByUserId(userId, updateData);
      }

      // Send notifications for significant changes
      if (changes.email && previousValues?.email) {
        await this.sendEmailChangeNotification(
          userId,
          changes.email,
          previousValues.email
        );
      }

      if (changes.phone && previousValues?.phone) {
        await this.sendPhoneChangeNotification(
          userId,
          changes.phone,
          previousValues.phone
        );
      }

      logger.info('User updated event processed successfully', {
        eventId: event.id,
        userId
      });

    } catch (error) {
      logger.error('Failed to process user updated event', {
        eventId: event.id,
        userId,
        error
      });
      throw error;
    }
  }

  private async handleUserDeleted(event: UserDeletedEvent): Promise<void> {
    const { userId, email } = event.data;

    logger.info('Processing user deleted event', {
      eventId: event.id,
      userId,
      email
    });

    try {
      // Send account deletion confirmation
      await this.sendAccountDeletionNotification(userId, email);

      // Clean up user preferences (soft delete or anonymize)
      await this.userPreferencesModel.deleteByUserId(userId);

      // Cancel any pending notifications for this user
      await this.cancelPendingNotifications(userId);

      logger.info('User deleted event processed successfully', {
        eventId: event.id,
        userId
      });

    } catch (error) {
      logger.error('Failed to process user deleted event', {
        eventId: event.id,
        userId,
        error
      });
      throw error;
    }
  }

  private async sendWelcomeNotification(
    userId: string,
    email: string,
    firstName?: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('welcome-email');
      if (!template) {
        logger.warn('Welcome email template not found');
        return;
      }

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'email',
        templateId: template.id,
        recipient: {
          email,
          name: firstName
        },
        data: {
          firstName: firstName || 'User',
          email
        },
        priority: 'normal',
        scheduledFor: new Date()
      });

      await this.queueManager.addEmailJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { email, name: firstName },
        data: { firstName: firstName || 'User', email },
        priority: 'normal'
      });

      logger.info('Welcome notification queued', {
        userId,
        notificationId: notification.id
      });

    } catch (error) {
      logger.error('Failed to send welcome notification', {
        userId,
        email,
        error
      });
    }
  }

  private async sendEmailVerificationNotification(
    userId: string,
    email: string,
    firstName?: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('email-verification');
      if (!template) {
        logger.warn('Email verification template not found');
        return;
      }

      const verificationToken = this.generateVerificationToken();
      const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'email',
        templateId: template.id,
        recipient: {
          email,
          name: firstName
        },
        data: {
          firstName: firstName || 'User',
          verificationUrl,
          verificationToken
        },
        priority: 'high',
        scheduledFor: new Date()
      });

      await this.queueManager.addEmailJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { email, name: firstName },
        data: {
          firstName: firstName || 'User',
          verificationUrl,
          verificationToken
        },
        priority: 'high'
      });

      logger.info('Email verification notification queued', {
        userId,
        notificationId: notification.id
      });

    } catch (error) {
      logger.error('Failed to send email verification notification', {
        userId,
        email,
        error
      });
    }
  }

  private async sendSmsVerificationNotification(
    userId: string,
    phone: string,
    firstName?: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('sms-verification');
      if (!template) {
        logger.warn('SMS verification template not found');
        return;
      }

      const verificationCode = this.generateVerificationCode();

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'sms',
        templateId: template.id,
        recipient: {
          phone,
          name: firstName
        },
        data: {
          firstName: firstName || 'User',
          verificationCode
        },
        priority: 'high',
        scheduledFor: new Date()
      });

      await this.queueManager.addSmsJob({
        notificationId: notification.id,
        userId,
        templateId: template.id,
        recipient: { phone, name: firstName },
        data: {
          firstName: firstName || 'User',
          verificationCode
        },
        priority: 'high'
      });

      logger.info('SMS verification notification queued', {
        userId,
        notificationId: notification.id
      });

    } catch (error) {
      logger.error('Failed to send SMS verification notification', {
        userId,
        phone,
        error
      });
    }
  }

  private async sendEmailChangeNotification(
    userId: string,
    newEmail: string,
    oldEmail: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('email-change-notification');
      if (!template) {
        logger.warn('Email change notification template not found');
        return;
      }

      // Send to both old and new email addresses
      const emails = [oldEmail, newEmail];
      
      for (const email of emails) {
        const notification = await this.notificationService.create({
          userId,
          type: 'security',
          channel: 'email',
          templateId: template.id,
          recipient: { email },
          data: {
            oldEmail,
            newEmail,
            changeDate: new Date().toISOString()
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
            oldEmail,
            newEmail,
            changeDate: new Date().toISOString()
          },
          priority: 'high'
        });
      }

      logger.info('Email change notifications queued', {
        userId,
        oldEmail,
        newEmail
      });

    } catch (error) {
      logger.error('Failed to send email change notification', {
        userId,
        newEmail,
        oldEmail,
        error
      });
    }
  }

  private async sendPhoneChangeNotification(
    userId: string,
    newPhone: string,
    oldPhone: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('phone-change-notification');
      if (!template) {
        logger.warn('Phone change notification template not found');
        return;
      }

      // Send to both old and new phone numbers
      const phones = [oldPhone, newPhone];
      
      for (const phone of phones) {
        const notification = await this.notificationService.create({
          userId,
          type: 'security',
          channel: 'sms',
          templateId: template.id,
          recipient: { phone },
          data: {
            oldPhone,
            newPhone,
            changeDate: new Date().toISOString()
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
            oldPhone,
            newPhone,
            changeDate: new Date().toISOString()
          },
          priority: 'high'
        });
      }

      logger.info('Phone change notifications queued', {
        userId,
        oldPhone,
        newPhone
      });

    } catch (error) {
      logger.error('Failed to send phone change notification', {
        userId,
        newPhone,
        oldPhone,
        error
      });
    }
  }

  private async sendAccountDeletionNotification(
    userId: string,
    email: string
  ): Promise<void> {
    try {
      const template = await this.templateService.getBySlug('account-deletion-confirmation');
      if (!template) {
        logger.warn('Account deletion confirmation template not found');
        return;
      }

      const notification = await this.notificationService.create({
        userId,
        type: 'transactional',
        channel: 'email',
        templateId: template.id,
        recipient: { email },
        data: {
          email,
          deletionDate: new Date().toISOString()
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
          email,
          deletionDate: new Date().toISOString()
        },
        priority: 'high'
      });

      logger.info('Account deletion notification queued', {
        userId,
        notificationId: notification.id
      });

    } catch (error) {
      logger.error('Failed to send account deletion notification', {
        userId,
        email,
        error
      });
    }
  }

  private async cancelPendingNotifications(userId: string): Promise<void> {
    try {
      // Get pending notifications for the user
      const pendingNotifications = await this.notificationService.list({
        userId,
        status: ['pending', 'scheduled']
      });

      // Cancel each pending notification
      for (const notification of pendingNotifications.notifications) {
        await this.notificationService.cancel(notification.id, userId);
      }

      logger.info('Cancelled pending notifications for deleted user', {
        userId,
        cancelledCount: pendingNotifications.notifications.length
      });

    } catch (error) {
      logger.error('Failed to cancel pending notifications', {
        userId,
        error
      });
    }
  }

  private generateUnsubscribeToken(): string {
    return require('crypto').randomBytes(32).toString('hex');
  }

  private generateVerificationToken(): string {
    return require('crypto').randomBytes(32).toString('hex');
  }

  private generateVerificationCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }
}