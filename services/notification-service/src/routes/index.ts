import { Router } from 'express';
import { createNotificationRoutes } from './notification.routes';
import { createTemplateRoutes } from './template.routes';
import { createUserPreferencesRoutes } from './user-preferences.routes';
import { createHealthRoutes } from './health.routes';
import { NotificationController } from '@/controllers/notification.controller';
import { TemplateController } from '@/controllers/template.controller';
import { UserPreferencesController } from '@/controllers/user-preferences.controller';
import { HealthController } from '@/controllers/health.controller';

export interface RouteControllers {
  notificationController: NotificationController;
  templateController: TemplateController;
  userPreferencesController: UserPreferencesController;
  healthController: HealthController;
}

export function createRoutes(controllers: RouteControllers): Router {
  const router = Router();

  // API version prefix
  const apiV1 = Router();

  // Mount route modules
  apiV1.use('/notifications', createNotificationRoutes(controllers.notificationController));
  apiV1.use('/templates', createTemplateRoutes(controllers.templateController));
  apiV1.use('/preferences', createUserPreferencesRoutes(controllers.userPreferencesController));
  apiV1.use('/health', createHealthRoutes(controllers.healthController));

  // Mount API version
  router.use('/api/v1', apiV1);

  // Health check at root level for load balancers
  router.use('/health', createHealthRoutes(controllers.healthController));

  return router;
}

export {
  createNotificationRoutes,
  createTemplateRoutes,
  createUserPreferencesRoutes,
  createHealthRoutes
};