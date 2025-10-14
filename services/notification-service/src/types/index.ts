import { Request } from 'express';
import { 
  Notification, 
  NotificationType, 
  NotificationStatus, 
  NotificationPriority, 
  NotificationCategory,
  NotificationContent,
  NotificationRecipient,
  NotificationSchedule,
  NotificationMetadata
} from '@/models/notification';
import { Template, TemplateStatus } from '@/models/template';
import { UserPreferences } from '@/models/user-preferences';

// Express Request Extensions
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    permissions: string[];
  };
  requestId?: string;
}

// API Request/Response Types
export interface CreateNotificationRequest {
  type: NotificationType;
  recipients: NotificationRecipient[];
  content?: NotificationContent;
  templateId?: string;
  templateData?: Record<string, any>;
  priority?: NotificationPriority;
  category?: NotificationCategory;
  schedule?: NotificationSchedule;
  metadata?: NotificationMetadata;
  webhookUrl?: string;
  webhookEvents?: NotificationStatus[];
}

export interface CreateNotificationResponse {
  success: boolean;
  data?: {
    notification: Notification;
  };
  error?: string;
}

export interface GetNotificationResponse {
  success: boolean;
  data?: {
    notification: Notification;
  };
  error?: string;
}

export interface GetNotificationsResponse {
  success: boolean;
  data?: {
    notifications: Notification[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
  error?: string;
}

export interface UpdateNotificationRequest {
  status?: NotificationStatus;
  content?: Partial<NotificationContent>;
  schedule?: NotificationSchedule;
  metadata?: NotificationMetadata;
}

export interface UpdateNotificationResponse {
  success: boolean;
  data?: {
    notification: Notification;
  };
  error?: string;
}

export interface CreateTemplateRequest {
  name: string;
  type: NotificationType[];
  category: NotificationCategory;
  defaultLanguage: string;
  localizations: Array<{
    language: string;
    content: NotificationContent;
  }>;
  variables?: Array<{
    name: string;
    type: string;
    required: boolean;
    defaultValue?: any;
    description?: string;
  }>;
  metadata?: {
    tags?: string[];
    description?: string;
  };
}

export interface CreateTemplateResponse {
  success: boolean;
  data?: {
    template: Template;
  };
  error?: string;
}

export interface GetTemplateResponse {
  success: boolean;
  data?: {
    template: Template;
  };
  error?: string;
}

export interface GetTemplatesResponse {
  success: boolean;
  data?: {
    templates: Template[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
  error?: string;
}

export interface UpdateTemplateRequest {
  name?: string;
  type?: NotificationType[];
  category?: NotificationCategory;
  status?: TemplateStatus;
  localizations?: Array<{
    language: string;
    content: NotificationContent;
  }>;
  variables?: Array<{
    name: string;
    type: string;
    required: boolean;
    defaultValue?: any;
    description?: string;
  }>;
  metadata?: {
    tags?: string[];
    description?: string;
  };
}

export interface UpdateTemplateResponse {
  success: boolean;
  data?: {
    template: Template;
  };
  error?: string;
}

export interface GetUserPreferencesResponse {
  success: boolean;
  data?: {
    preferences: UserPreferences;
  };
  error?: string;
}

export interface UpdateUserPreferencesRequest {
  language?: string;
  timezone?: string;
  locale?: string;
  contactInfo?: {
    email?: string;
    phone?: string;
  };
  preferences?: {
    [key in NotificationType]?: {
      [key in NotificationCategory]?: {
        enabled?: boolean;
        quietHours?: {
          enabled: boolean;
          startTime: string;
          endTime: string;
          timezone: string;
        };
        frequency?: {
          immediate: boolean;
          digest: boolean;
          digestFrequency?: 'daily' | 'weekly' | 'monthly';
          digestTime?: string;
        };
      };
    };
  };
  globalSettings?: {
    enabled?: boolean;
    doNotDisturb?: boolean;
    doNotDisturbSchedule?: {
      enabled: boolean;
      startTime: string;
      endTime: string;
      timezone: string;
      daysOfWeek: number[];
    };
  };
  subscriptions?: {
    newsletters?: boolean;
    productUpdates?: boolean;
    securityAlerts?: boolean;
    marketingEmails?: boolean;
    smsAlerts?: boolean;
    pushNotifications?: boolean;
  };
}

export interface UpdateUserPreferencesResponse {
  success: boolean;
  data?: {
    preferences: UserPreferences;
  };
  error?: string;
}

// Event Types
export interface BaseEvent {
  id: string;
  type: string;
  timestamp: Date;
  version: string;
  source: string;
  correlationId?: string;
}

export interface UserCreatedEvent extends BaseEvent {
  type: 'user.created';
  data: {
    userId: string;
    email: string;
    name: string;
    language?: string;
    timezone?: string;
  };
}

export interface UserUpdatedEvent extends BaseEvent {
  type: 'user.updated';
  data: {
    userId: string;
    email?: string;
    name?: string;
    language?: string;
    timezone?: string;
  };
}

export interface OrderCreatedEvent extends BaseEvent {
  type: 'order.created';
  data: {
    orderId: string;
    userId: string;
    userEmail: string;
    orderNumber: string;
    totalAmount: number;
    currency: string;
    items: Array<{
      productId: string;
      name: string;
      quantity: number;
      price: number;
    }>;
  };
}

export interface OrderUpdatedEvent extends BaseEvent {
  type: 'order.updated';
  data: {
    orderId: string;
    userId: string;
    userEmail: string;
    status: string;
    previousStatus?: string;
  };
}

export interface PaymentProcessedEvent extends BaseEvent {
  type: 'payment.processed';
  data: {
    paymentId: string;
    orderId: string;
    userId: string;
    userEmail: string;
    amount: number;
    currency: string;
    status: string;
  };
}

export interface NotificationSentEvent extends BaseEvent {
  type: 'notification.sent';
  data: {
    notificationId: string;
    userId: string;
    type: NotificationType;
    status: NotificationStatus;
    channel: string;
  };
}

export interface NotificationDeliveredEvent extends BaseEvent {
  type: 'notification.delivered';
  data: {
    notificationId: string;
    userId: string;
    type: NotificationType;
    deliveredAt: Date;
  };
}

export interface NotificationFailedEvent extends BaseEvent {
  type: 'notification.failed';
  data: {
    notificationId: string;
    userId: string;
    type: NotificationType;
    error: string;
    retryCount: number;
  };
}

export type Event = 
  | UserCreatedEvent 
  | UserUpdatedEvent 
  | OrderCreatedEvent 
  | OrderUpdatedEvent 
  | PaymentProcessedEvent
  | NotificationSentEvent
  | NotificationDeliveredEvent
  | NotificationFailedEvent;

// Service Interfaces
export interface EmailService {
  sendEmail(notification: Notification): Promise<{ success: boolean; messageId?: string; error?: string }>;
  verifyConfiguration(): Promise<boolean>;
}

export interface SmsService {
  sendSms(notification: Notification): Promise<{ success: boolean; messageId?: string; error?: string }>;
  verifyConfiguration(): Promise<boolean>;
}

export interface PushService {
  sendPush(notification: Notification): Promise<{ success: boolean; messageId?: string; error?: string }>;
  verifyConfiguration(): Promise<boolean>;
}

export interface TemplateService {
  renderTemplate(
    templateId: string, 
    data: Record<string, any>, 
    language?: string
  ): Promise<NotificationContent>;
  validateTemplate(template: Template): Promise<{ isValid: boolean; errors: string[] }>;
  precompileTemplate(template: Template): Promise<void>;
}

export interface NotificationService {
  createNotification(request: CreateNotificationRequest): Promise<Notification>;
  getNotification(id: string): Promise<Notification | null>;
  updateNotification(id: string, updates: UpdateNotificationRequest): Promise<Notification | null>;
  deleteNotification(id: string): Promise<boolean>;
  sendNotification(id: string): Promise<{ success: boolean; error?: string }>;
  scheduleNotification(notification: Notification): Promise<void>;
  cancelNotification(id: string): Promise<boolean>;
  retryNotification(id: string): Promise<{ success: boolean; error?: string }>;
  getNotificationsByUser(userId: string, options?: PaginationOptions): Promise<{
    notifications: Notification[];
    pagination: PaginationInfo;
  }>;
  getNotificationStats(): Promise<{
    total: number;
    byStatus: Record<NotificationStatus, number>;
    byType: Record<NotificationType, number>;
    byCategory: Record<NotificationCategory, number>;
  }>;
}

// Utility Types
export interface PaginationOptions {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  filters?: Record<string, any>;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  pagination?: PaginationInfo;
  metadata?: Record<string, any>;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: Date;
  uptime: number;
  version: string;
  services: {
    redis: 'healthy' | 'unhealthy';
    nats: 'healthy' | 'unhealthy';
    email: 'healthy' | 'unhealthy';
    sms: 'healthy' | 'unhealthy';
    push: 'healthy' | 'unhealthy';
  };
  metrics?: {
    totalNotifications: number;
    pendingNotifications: number;
    failedNotifications: number;
    successRate: number;
  };
}

// Queue Job Types
export interface EmailJob {
  notificationId: string;
  type: 'email';
  priority: number;
  attempts: number;
  data: {
    notification: Notification;
  };
}

export interface SmsJob {
  notificationId: string;
  type: 'sms';
  priority: number;
  attempts: number;
  data: {
    notification: Notification;
  };
}

export interface PushJob {
  notificationId: string;
  type: 'push';
  priority: number;
  attempts: number;
  data: {
    notification: Notification;
  };
}

export type QueueJob = EmailJob | SmsJob | PushJob;

// Webhook Types
export interface WebhookPayload {
  event: string;
  timestamp: Date;
  data: {
    notificationId: string;
    userId: string;
    type: NotificationType;
    status: NotificationStatus;
    metadata?: Record<string, any>;
  };
  signature: string;
}

// Metrics Types
export interface NotificationMetrics {
  totalSent: number;
  totalDelivered: number;
  totalFailed: number;
  successRate: number;
  averageDeliveryTime: number;
  byType: Record<NotificationType, {
    sent: number;
    delivered: number;
    failed: number;
    successRate: number;
  }>;
  byCategory: Record<NotificationCategory, {
    sent: number;
    delivered: number;
    failed: number;
    successRate: number;
  }>;
  hourlyStats: Array<{
    hour: string;
    sent: number;
    delivered: number;
    failed: number;
  }>;
}

// Error Types
export class NotificationError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public details?: any
  ) {
    super(message);
    this.name = 'NotificationError';
  }
}

export class ValidationError extends NotificationError {
  constructor(message: string, details?: any) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends NotificationError {
  constructor(resource: string, id: string) {
    super(`${resource} with id ${id} not found`, 'NOT_FOUND', 404);
    this.name = 'NotFoundError';
  }
}

export class UnauthorizedError extends NotificationError {
  constructor(message: string = 'Unauthorized') {
    super(message, 'UNAUTHORIZED', 401);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends NotificationError {
  constructor(message: string = 'Forbidden') {
    super(message, 'FORBIDDEN', 403);
    this.name = 'ForbiddenError';
  }
}

export class RateLimitError extends NotificationError {
  constructor(message: string = 'Rate limit exceeded') {
    super(message, 'RATE_LIMIT_EXCEEDED', 429);
    this.name = 'RateLimitError';
  }
}

export class ServiceUnavailableError extends NotificationError {
  constructor(service: string) {
    super(`${service} service is unavailable`, 'SERVICE_UNAVAILABLE', 503);
    this.name = 'ServiceUnavailableError';
  }
}