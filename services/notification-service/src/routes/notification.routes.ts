import { Router } from 'express';
import { NotificationController } from '@/controllers/notification.controller';
import { validateRequest, validateQuery, validateParams } from '@/utils/validation';
import { 
  createNotificationSchema, 
  updateNotificationSchema,
  idSchema,
  paginationSchema
} from '@/utils/validation';
import { authMiddleware, requireAuth } from '@/middleware/auth';
import { rateLimitMiddleware } from '@/middleware/rate-limit';

export function createNotificationRoutes(notificationController: NotificationController): Router {
  const router = Router();

  // Apply authentication middleware to all routes
  router.use(authMiddleware);

  /**
   * @route POST /notifications
   * @desc Create a new notification
   * @access Private
   */
  router.post(
    '/',
    requireAuth,
    rateLimitMiddleware('notification-create', 100, 3600), // 100 per hour
    validateRequest(createNotificationSchema),
    notificationController.createNotification.bind(notificationController)
  );

  /**
   * @route GET /notifications
   * @desc List notifications with filtering and pagination
   * @access Private
   */
  router.get(
    '/',
    requireAuth,
    validateQuery(paginationSchema.keys({
      status: require('joi').string().valid('pending', 'queued', 'sending', 'sent', 'failed', 'cancelled', 'partially_sent'),
      type: require('joi').string().valid('email', 'sms', 'push', 'inApp'),
      category: require('joi').string(),
      userId: require('joi').string(),
      startDate: require('joi').date().iso(),
      endDate: require('joi').date().iso().min(require('joi').ref('startDate'))
    })),
    notificationController.listNotifications.bind(notificationController)
  );

  /**
   * @route GET /notifications/stats
   * @desc Get notification statistics
   * @access Private
   */
  router.get(
    '/stats',
    requireAuth,
    validateQuery(require('joi').object({
      startDate: require('joi').date().iso(),
      endDate: require('joi').date().iso().min(require('joi').ref('startDate')),
      groupBy: require('joi').string().valid('hour', 'day', 'week', 'month').default('day')
    })),
    notificationController.getNotificationStats.bind(notificationController)
  );

  /**
   * @route GET /notifications/:id
   * @desc Get a specific notification by ID
   * @access Private
   */
  router.get(
    '/:id',
    requireAuth,
    validateParams(idSchema),
    notificationController.getNotification.bind(notificationController)
  );

  /**
   * @route PUT /notifications/:id
   * @desc Update a notification
   * @access Private
   */
  router.put(
    '/:id',
    requireAuth,
    validateParams(idSchema),
    validateRequest(updateNotificationSchema),
    notificationController.updateNotification.bind(notificationController)
  );

  /**
   * @route DELETE /notifications/:id
   * @desc Delete a notification
   * @access Private
   */
  router.delete(
    '/:id',
    requireAuth,
    validateParams(idSchema),
    notificationController.deleteNotification.bind(notificationController)
  );

  /**
   * @route POST /notifications/:id/retry
   * @desc Retry a failed notification
   * @access Private
   */
  router.post(
    '/:id/retry',
    requireAuth,
    rateLimitMiddleware('notification-retry', 10, 3600), // 10 retries per hour
    validateParams(idSchema),
    notificationController.retryNotification.bind(notificationController)
  );

  /**
   * @route POST /notifications/:id/cancel
   * @desc Cancel a pending or scheduled notification
   * @access Private
   */
  router.post(
    '/:id/cancel',
    requireAuth,
    validateParams(idSchema),
    notificationController.cancelNotification.bind(notificationController)
  );

  return router;
}