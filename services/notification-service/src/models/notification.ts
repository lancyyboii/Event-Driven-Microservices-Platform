import { v4 as uuidv4 } from 'uuid';
import moment from 'moment';

export enum NotificationType {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app'
}

export enum NotificationStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  BOUNCED = 'bounced',
  OPENED = 'opened',
  CLICKED = 'clicked'
}

export enum NotificationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent'
}

export enum NotificationCategory {
  TRANSACTIONAL = 'transactional',
  PROMOTIONAL = 'promotional',
  SYSTEM = 'system',
  SECURITY = 'security',
  MARKETING = 'marketing'
}

export interface NotificationAttachment {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url?: string;
  content?: Buffer;
}

export interface NotificationMetadata {
  source?: string;
  campaign?: string;
  tags?: string[];
  customData?: Record<string, any>;
  tracking?: {
    openTracking?: boolean;
    clickTracking?: boolean;
    deliveryTracking?: boolean;
  };
}

export interface EmailContent {
  subject: string;
  htmlBody?: string;
  textBody?: string;
  attachments?: NotificationAttachment[];
  replyTo?: string;
  cc?: string[];
  bcc?: string[];
}

export interface SmsContent {
  message: string;
  mediaUrls?: string[];
}

export interface PushContent {
  title: string;
  body: string;
  icon?: string;
  badge?: number;
  sound?: string;
  data?: Record<string, any>;
  actions?: Array<{
    action: string;
    title: string;
    icon?: string;
  }>;
}

export interface InAppContent {
  title: string;
  message: string;
  actionUrl?: string;
  actionText?: string;
  imageUrl?: string;
}

export interface NotificationContent {
  email?: EmailContent;
  sms?: SmsContent;
  push?: PushContent;
  inApp?: InAppContent;
}

export interface NotificationRecipient {
  userId?: string;
  email?: string;
  phone?: string;
  deviceTokens?: string[];
  name?: string;
  language?: string;
  timezone?: string;
  preferences?: {
    email?: boolean;
    sms?: boolean;
    push?: boolean;
    inApp?: boolean;
  };
}

export interface NotificationDeliveryAttempt {
  id: string;
  attemptNumber: number;
  timestamp: Date;
  status: NotificationStatus;
  error?: string;
  response?: any;
  duration?: number;
}

export interface NotificationTracking {
  sentAt?: Date;
  deliveredAt?: Date;
  openedAt?: Date;
  clickedAt?: Date;
  bouncedAt?: Date;
  failedAt?: Date;
  deliveryAttempts: NotificationDeliveryAttempt[];
  externalId?: string;
  providerResponse?: any;
}

export interface NotificationSchedule {
  scheduledFor?: Date;
  timezone?: string;
  recurring?: {
    pattern: 'daily' | 'weekly' | 'monthly' | 'yearly';
    interval: number;
    endDate?: Date;
    daysOfWeek?: number[];
    dayOfMonth?: number;
  };
}

export interface Notification {
  id: string;
  type: NotificationType;
  status: NotificationStatus;
  priority: NotificationPriority;
  category: NotificationCategory;
  
  // Recipients
  recipients: NotificationRecipient[];
  
  // Content
  content: NotificationContent;
  templateId?: string;
  templateData?: Record<string, any>;
  
  // Scheduling
  schedule?: NotificationSchedule;
  
  // Metadata
  metadata?: NotificationMetadata;
  
  // Tracking
  tracking: NotificationTracking;
  
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  expiresAt?: Date;
  
  // Retry configuration
  retryConfig?: {
    maxAttempts: number;
    backoffFactor: number;
    initialDelay: number;
    maxDelay: number;
  };
  
  // Webhook configuration
  webhookUrl?: string;
  webhookEvents?: NotificationStatus[];
}

export class NotificationModel {
  private notifications: Map<string, Notification> = new Map();

  create(data: Partial<Notification>): Notification {
    const notification: Notification = {
      id: data.id || uuidv4(),
      type: data.type || NotificationType.EMAIL,
      status: NotificationStatus.PENDING,
      priority: data.priority || NotificationPriority.NORMAL,
      category: data.category || NotificationCategory.TRANSACTIONAL,
      recipients: data.recipients || [],
      content: data.content || {},
      templateId: data.templateId,
      templateData: data.templateData,
      schedule: data.schedule,
      metadata: data.metadata,
      tracking: {
        deliveryAttempts: [],
        ...data.tracking
      },
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: data.expiresAt,
      retryConfig: data.retryConfig,
      webhookUrl: data.webhookUrl,
      webhookEvents: data.webhookEvents
    };

    this.notifications.set(notification.id, notification);
    return notification;
  }

  findById(id: string): Notification | undefined {
    return this.notifications.get(id);
  }

  findByUserId(userId: string): Notification[] {
    return Array.from(this.notifications.values()).filter(notification =>
      notification.recipients.some(recipient => recipient.userId === userId)
    );
  }

  findByStatus(status: NotificationStatus): Notification[] {
    return Array.from(this.notifications.values()).filter(notification =>
      notification.status === status
    );
  }

  findByType(type: NotificationType): Notification[] {
    return Array.from(this.notifications.values()).filter(notification =>
      notification.type === type
    );
  }

  findByCategory(category: NotificationCategory): Notification[] {
    return Array.from(this.notifications.values()).filter(notification =>
      notification.category === category
    );
  }

  findScheduled(): Notification[] {
    const now = new Date();
    return Array.from(this.notifications.values()).filter(notification =>
      notification.schedule?.scheduledFor &&
      notification.schedule.scheduledFor <= now &&
      notification.status === NotificationStatus.PENDING
    );
  }

  findExpired(): Notification[] {
    const now = new Date();
    return Array.from(this.notifications.values()).filter(notification =>
      notification.expiresAt &&
      notification.expiresAt <= now &&
      notification.status === NotificationStatus.PENDING
    );
  }

  update(id: string, updates: Partial<Notification>): Notification | undefined {
    const notification = this.notifications.get(id);
    if (!notification) {
      return undefined;
    }

    const updatedNotification = {
      ...notification,
      ...updates,
      id: notification.id, // Prevent ID changes
      updatedAt: new Date()
    };

    this.notifications.set(id, updatedNotification);
    return updatedNotification;
  }

  updateStatus(id: string, status: NotificationStatus, error?: string): Notification | undefined {
    const notification = this.notifications.get(id);
    if (!notification) {
      return undefined;
    }

    const now = new Date();
    const tracking = { ...notification.tracking };

    // Update tracking timestamps
    switch (status) {
      case NotificationStatus.SENT:
        tracking.sentAt = now;
        break;
      case NotificationStatus.DELIVERED:
        tracking.deliveredAt = now;
        break;
      case NotificationStatus.OPENED:
        tracking.openedAt = now;
        break;
      case NotificationStatus.CLICKED:
        tracking.clickedAt = now;
        break;
      case NotificationStatus.BOUNCED:
        tracking.bouncedAt = now;
        break;
      case NotificationStatus.FAILED:
        tracking.failedAt = now;
        break;
    }

    return this.update(id, {
      status,
      tracking,
      ...(error && { error })
    });
  }

  addDeliveryAttempt(
    id: string,
    attempt: Omit<NotificationDeliveryAttempt, 'id'>
  ): Notification | undefined {
    const notification = this.notifications.get(id);
    if (!notification) {
      return undefined;
    }

    const deliveryAttempt: NotificationDeliveryAttempt = {
      id: uuidv4(),
      ...attempt
    };

    const tracking = {
      ...notification.tracking,
      deliveryAttempts: [...notification.tracking.deliveryAttempts, deliveryAttempt]
    };

    return this.update(id, { tracking });
  }

  delete(id: string): boolean {
    return this.notifications.delete(id);
  }

  deleteExpired(): number {
    const expiredNotifications = this.findExpired();
    let deletedCount = 0;

    for (const notification of expiredNotifications) {
      if (this.delete(notification.id)) {
        deletedCount++;
      }
    }

    return deletedCount;
  }

  deleteOlderThan(days: number): number {
    const cutoffDate = moment().subtract(days, 'days').toDate();
    const oldNotifications = Array.from(this.notifications.values()).filter(
      notification => notification.createdAt < cutoffDate
    );

    let deletedCount = 0;
    for (const notification of oldNotifications) {
      if (this.delete(notification.id)) {
        deletedCount++;
      }
    }

    return deletedCount;
  }

  getStats(): {
    total: number;
    byStatus: Record<NotificationStatus, number>;
    byType: Record<NotificationType, number>;
    byCategory: Record<NotificationCategory, number>;
    byPriority: Record<NotificationPriority, number>;
  } {
    const notifications = Array.from(this.notifications.values());
    
    const byStatus = {} as Record<NotificationStatus, number>;
    const byType = {} as Record<NotificationType, number>;
    const byCategory = {} as Record<NotificationCategory, number>;
    const byPriority = {} as Record<NotificationPriority, number>;

    // Initialize counters
    Object.values(NotificationStatus).forEach(status => byStatus[status] = 0);
    Object.values(NotificationType).forEach(type => byType[type] = 0);
    Object.values(NotificationCategory).forEach(category => byCategory[category] = 0);
    Object.values(NotificationPriority).forEach(priority => byPriority[priority] = 0);

    // Count notifications
    notifications.forEach(notification => {
      byStatus[notification.status]++;
      byType[notification.type]++;
      byCategory[notification.category]++;
      byPriority[notification.priority]++;
    });

    return {
      total: notifications.length,
      byStatus,
      byType,
      byCategory,
      byPriority
    };
  }

  clear(): void {
    this.notifications.clear();
  }

  getAll(): Notification[] {
    return Array.from(this.notifications.values());
  }
}

export const notificationModel = new NotificationModel();