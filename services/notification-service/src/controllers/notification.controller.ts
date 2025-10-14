import { Request, Response } from 'express';
import { logger } from '@/utils/logger';
import { 
  NotificationService, 
  CreateNotificationRequest, 
  UpdateNotificationRequest,
  AuthenticatedRequest,
  ApiResponse,
  PaginationOptions
} from '@/types';
import { NotificationModel } from '@/models/notification';
import { QueueManager } from '@/queues';
import { rateLimiter } from '@/utils/rate-limiter';

export class NotificationController {
  private notificationService: NotificationService;
  private notificationModel: NotificationModel;
  private queueManager: QueueManager;

  constructor(
    notificationService: NotificationService,
    notificationModel: NotificationModel,
    queueManager: QueueManager
  ) {
    this.notificationService = notificationService;
    this.notificationModel = notificationModel;
    this.queueManager = queueManager;
  }

  async createNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const request: CreateNotificationRequest = req.body;
      
      logger.info('Creating notification', {
        userId: req.user?.id,
        type: request.type,
        recipients: request.recipients?.length
      });

      // Rate limiting check
      const rateLimitResult = await rateLimiter.checkLimit(
        `notification:${req.user?.id || req.ip}`,
        100, // 100 notifications per hour
        3600
      );

      if (!rateLimitResult.allowed) {
        res.status(429).json({
          success: false,
          error: 'Rate limit exceeded',
          retryAfter: rateLimitResult.retryAfter
        });
        return;
      }

      // Create notification
      const notification = await this.notificationService.createNotification(request);

      // Add to appropriate queue based on type and schedule
      if (request.schedule?.scheduledFor && new Date(request.schedule.scheduledFor) > new Date()) {
        // Schedule for later
        await this.queueManager.addScheduledJob({
          notificationId: notification.id,
          originalJobData: {
            type: request.type,
            notificationId: notification.id,
            recipients: request.recipients,
            content: request.content,
            templateId: request.templateId,
            templateData: request.templateData,
            metadata: request.metadata
          },
          scheduledFor: request.schedule.scheduledFor,
          priority: request.priority || 'normal'
        });
      } else {
        // Send immediately
        switch (request.type) {
          case 'email':
            await this.queueManager.addEmailJob({
              notificationId: notification.id,
              recipients: request.recipients,
              content: request.content.email!,
              templateId: request.templateId,
              templateData: request.templateData,
              metadata: request.metadata,
              priority: request.priority || 'normal'
            });
            break;

          case 'sms':
            await this.queueManager.addSmsJob({
              notificationId: notification.id,
              recipients: request.recipients,
              content: request.content.sms!,
              templateId: request.templateId,
              templateData: request.templateData,
              metadata: request.metadata,
              priority: request.priority || 'normal'
            });
            break;

          case 'push':
            await this.queueManager.addPushJob({
              notificationId: notification.id,
              recipients: request.recipients,
              content: request.content.push!,
              templateId: request.templateId,
              templateData: request.templateData,
              metadata: request.metadata,
              priority: request.priority || 'normal'
            });
            break;

          case 'inApp':
            await this.queueManager.addInAppJob({
              notificationId: notification.id,
              recipients: request.recipients,
              content: request.content.inApp!,
              templateId: request.templateId,
              templateData: request.templateData,
              metadata: request.metadata,
              priority: request.priority || 'normal'
            });
            break;

          default:
            throw new Error(`Unsupported notification type: ${request.type}`);
        }
      }

      const response: ApiResponse<any> = {
        success: true,
        data: notification,
        message: 'Notification created successfully'
      };

      res.status(201).json(response);

    } catch (error) {
      logger.error('Failed to create notification', {
        error,
        userId: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to create notification'
      };

      res.status(400).json(response);
    }
  }

  async getNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      
      logger.info('Getting notification', { id, userId: req.user?.id });

      const notification = await this.notificationModel.findById(id);
      
      if (!notification) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Notification not found',
          message: 'The requested notification does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Check if user has permission to view this notification
      if (req.user?.role !== 'admin' && !this.hasNotificationAccess(notification, req.user?.id)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to view this notification'
        };
        res.status(403).json(response);
        return;
      }

      const response: ApiResponse<any> = {
        success: true,
        data: notification,
        message: 'Notification retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get notification', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve notification'
      };

      res.status(500).json(response);
    }
  }

  async listNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        page = 1,
        limit = 20,
        status,
        type,
        category,
        userId,
        startDate,
        endDate
      } = req.query;

      logger.info('Listing notifications', {
        userId: req.user?.id,
        filters: { status, type, category, userId, startDate, endDate }
      });

      const pagination: PaginationOptions = {
        page: parseInt(page as string),
        limit: Math.min(parseInt(limit as string), 100), // Max 100 per page
        offset: (parseInt(page as string) - 1) * parseInt(limit as string)
      };

      // Build filters
      const filters: any = {};
      if (status) filters.status = status;
      if (type) filters.type = type;
      if (category) filters.category = category;
      
      // Non-admin users can only see their own notifications
      if (req.user?.role !== 'admin') {
        filters.userId = req.user?.id;
      } else if (userId) {
        filters.userId = userId;
      }

      if (startDate) filters.startDate = new Date(startDate as string);
      if (endDate) filters.endDate = new Date(endDate as string);

      const notifications = await this.notificationModel.findMany(filters, pagination);
      const total = await this.notificationModel.count(filters);

      const response: ApiResponse<any> = {
        success: true,
        data: {
          notifications,
          pagination: {
            page: pagination.page,
            limit: pagination.limit,
            total,
            totalPages: Math.ceil(total / pagination.limit)
          }
        },
        message: 'Notifications retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to list notifications', {
        error,
        userId: req.user?.id,
        query: req.query
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve notifications'
      };

      res.status(500).json(response);
    }
  }

  async updateNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updates: UpdateNotificationRequest = req.body;

      logger.info('Updating notification', { id, userId: req.user?.id, updates });

      const notification = await this.notificationModel.findById(id);
      
      if (!notification) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Notification not found',
          message: 'The requested notification does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Check permissions
      if (req.user?.role !== 'admin' && !this.hasNotificationAccess(notification, req.user?.id)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to update this notification'
        };
        res.status(403).json(response);
        return;
      }

      const updatedNotification = await this.notificationModel.update(id, updates);

      const response: ApiResponse<any> = {
        success: true,
        data: updatedNotification,
        message: 'Notification updated successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to update notification', {
        error,
        id: req.params.id,
        userId: req.user?.id,
        updates: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to update notification'
      };

      res.status(400).json(response);
    }
  }

  async deleteNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Deleting notification', { id, userId: req.user?.id });

      const notification = await this.notificationModel.findById(id);
      
      if (!notification) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Notification not found',
          message: 'The requested notification does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Check permissions
      if (req.user?.role !== 'admin' && !this.hasNotificationAccess(notification, req.user?.id)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to delete this notification'
        };
        res.status(403).json(response);
        return;
      }

      await this.notificationModel.delete(id);

      const response: ApiResponse<null> = {
        success: true,
        data: null,
        message: 'Notification deleted successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to delete notification', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to delete notification'
      };

      res.status(500).json(response);
    }
  }

  async getNotificationStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        startDate,
        endDate,
        groupBy = 'day'
      } = req.query;

      logger.info('Getting notification stats', {
        userId: req.user?.id,
        startDate,
        endDate,
        groupBy
      });

      const filters: any = {};
      if (startDate) filters.startDate = new Date(startDate as string);
      if (endDate) filters.endDate = new Date(endDate as string);

      // Non-admin users can only see their own stats
      if (req.user?.role !== 'admin') {
        filters.userId = req.user?.id;
      }

      const stats = await this.notificationModel.getStats(filters);

      const response: ApiResponse<any> = {
        success: true,
        data: stats,
        message: 'Notification statistics retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get notification stats', {
        error,
        userId: req.user?.id,
        query: req.query
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve notification statistics'
      };

      res.status(500).json(response);
    }
  }

  async retryNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Retrying notification', { id, userId: req.user?.id });

      const notification = await this.notificationModel.findById(id);
      
      if (!notification) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Notification not found',
          message: 'The requested notification does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Check permissions
      if (req.user?.role !== 'admin' && !this.hasNotificationAccess(notification, req.user?.id)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to retry this notification'
        };
        res.status(403).json(response);
        return;
      }

      // Only allow retry for failed notifications
      if (notification.status !== 'failed' && notification.status !== 'partially_sent') {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid status',
          message: 'Only failed or partially sent notifications can be retried'
        };
        res.status(400).json(response);
        return;
      }

      // Add to retry queue
      await this.queueManager.addRetryJob({
        originalJobId: `notification-${id}`,
        originalJobData: {
          type: notification.type,
          notificationId: notification.id,
          recipients: notification.recipients,
          content: notification.content,
          templateId: notification.templateId,
          templateData: notification.templateData,
          metadata: notification.metadata
        },
        retryAttempt: (notification.deliveryAttempts?.length || 0) + 1,
        maxRetries: 3,
        notificationId: notification.id,
        priority: 'high'
      });

      // Update status to queued
      await this.notificationModel.updateStatus(id, 'queued');

      const response: ApiResponse<null> = {
        success: true,
        data: null,
        message: 'Notification retry queued successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to retry notification', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retry notification'
      };

      res.status(500).json(response);
    }
  }

  async cancelNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Cancelling notification', { id, userId: req.user?.id });

      const notification = await this.notificationModel.findById(id);
      
      if (!notification) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Notification not found',
          message: 'The requested notification does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Check permissions
      if (req.user?.role !== 'admin' && !this.hasNotificationAccess(notification, req.user?.id)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to cancel this notification'
        };
        res.status(403).json(response);
        return;
      }

      // Only allow cancellation for pending or scheduled notifications
      if (!['pending', 'scheduled', 'queued'].includes(notification.status)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid status',
          message: 'Only pending, scheduled, or queued notifications can be cancelled'
        };
        res.status(400).json(response);
        return;
      }

      // Update status to cancelled
      await this.notificationModel.updateStatus(id, 'cancelled');

      const response: ApiResponse<null> = {
        success: true,
        data: null,
        message: 'Notification cancelled successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to cancel notification', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to cancel notification'
      };

      res.status(500).json(response);
    }
  }

  private hasNotificationAccess(notification: any, userId?: string): boolean {
    if (!userId) return false;
    
    // Check if user is the creator or a recipient
    if (notification.metadata?.createdBy === userId) return true;
    
    // Check if user is in recipients
    return notification.recipients?.some((recipient: any) => 
      recipient.userId === userId
    ) || false;
  }
}