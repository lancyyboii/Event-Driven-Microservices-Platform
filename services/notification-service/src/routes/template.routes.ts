import { Router } from 'express';
import { TemplateController } from '@/controllers/template.controller';
import { validateRequest, validateQuery, validateParams } from '@/utils/validation';
import { 
  createTemplateSchema, 
  updateTemplateSchema,
  idSchema,
  paginationSchema
} from '@/utils/validation';
import { authMiddleware, requireAuth, requireRole } from '@/middleware/auth';
import { rateLimitMiddleware } from '@/middleware/rate-limit';

export function createTemplateRoutes(templateController: TemplateController): Router {
  const router = Router();

  // Apply authentication middleware to all routes
  router.use(authMiddleware);

  /**
   * @route POST /templates
   * @desc Create a new template
   * @access Private (Admin/Editor)
   */
  router.post(
    '/',
    requireAuth,
    requireRole(['admin', 'editor']),
    rateLimitMiddleware('template-create', 50, 3600), // 50 per hour
    validateRequest(createTemplateSchema),
    templateController.createTemplate.bind(templateController)
  );

  /**
   * @route GET /templates
   * @desc List templates with filtering and pagination
   * @access Private
   */
  router.get(
    '/',
    requireAuth,
    validateQuery(paginationSchema.keys({
      type: require('joi').string().valid('email', 'sms', 'push', 'inApp'),
      category: require('joi').string(),
      status: require('joi').string().valid('draft', 'published', 'archived'),
      tags: require('joi').string(), // Comma-separated tags
      search: require('joi').string().min(2).max(100)
    })),
    templateController.listTemplates.bind(templateController)
  );

  /**
   * @route POST /templates/preview
   * @desc Preview a template without saving
   * @access Private
   */
  router.post(
    '/preview',
    requireAuth,
    rateLimitMiddleware('template-preview', 100, 3600), // 100 per hour
    validateRequest(require('joi').object({
      content: require('joi').object().required(),
      type: require('joi').string().valid('email', 'sms', 'push', 'inApp').required(),
      data: require('joi').object().default({})
    })),
    templateController.previewTemplate.bind(templateController)
  );

  /**
   * @route GET /templates/slug/:slug
   * @desc Get a template by slug
   * @access Private
   */
  router.get(
    '/slug/:slug',
    requireAuth,
    validateParams(require('joi').object({
      slug: require('joi').string().required()
    })),
    templateController.getTemplateBySlug.bind(templateController)
  );

  /**
   * @route GET /templates/:id
   * @desc Get a specific template by ID
   * @access Private
   */
  router.get(
    '/:id',
    requireAuth,
    validateParams(idSchema),
    templateController.getTemplate.bind(templateController)
  );

  /**
   * @route PUT /templates/:id
   * @desc Update a template
   * @access Private (Admin/Editor)
   */
  router.put(
    '/:id',
    requireAuth,
    requireRole(['admin', 'editor']),
    validateParams(idSchema),
    validateRequest(updateTemplateSchema),
    templateController.updateTemplate.bind(templateController)
  );

  /**
   * @route DELETE /templates/:id
   * @desc Delete a template
   * @access Private (Admin)
   */
  router.delete(
    '/:id',
    requireAuth,
    requireRole(['admin']),
    validateParams(idSchema),
    templateController.deleteTemplate.bind(templateController)
  );

  /**
   * @route POST /templates/:id/publish
   * @desc Publish a template
   * @access Private (Admin/Editor)
   */
  router.post(
    '/:id/publish',
    requireAuth,
    requireRole(['admin', 'editor']),
    validateParams(idSchema),
    templateController.publishTemplate.bind(templateController)
  );

  /**
   * @route POST /templates/:id/unpublish
   * @desc Unpublish a template
   * @access Private (Admin/Editor)
   */
  router.post(
    '/:id/unpublish',
    requireAuth,
    requireRole(['admin', 'editor']),
    validateParams(idSchema),
    templateController.unpublishTemplate.bind(templateController)
  );

  /**
   * @route POST /templates/:id/clone
   * @desc Clone a template
   * @access Private (Admin/Editor)
   */
  router.post(
    '/:id/clone',
    requireAuth,
    requireRole(['admin', 'editor']),
    validateParams(idSchema),
    validateRequest(require('joi').object({
      name: require('joi').string().min(1).max(255),
      description: require('joi').string().max(1000)
    })),
    templateController.cloneTemplate.bind(templateController)
  );

  /**
   * @route POST /templates/:id/render
   * @desc Render a template with provided data
   * @access Private
   */
  router.post(
    '/:id/render',
    requireAuth,
    rateLimitMiddleware('template-render', 200, 3600), // 200 per hour
    validateParams(idSchema),
    validateRequest(require('joi').object({
      data: require('joi').object().default({}),
      language: require('joi').string().length(2).default('en')
    })),
    templateController.renderTemplate.bind(templateController)
  );

  /**
   * @route GET /templates/:id/stats
   * @desc Get template usage statistics
   * @access Private
   */
  router.get(
    '/:id/stats',
    requireAuth,
    validateParams(idSchema),
    templateController.getTemplateStats.bind(templateController)
  );

  /**
   * @route GET /templates/:id/variables
   * @desc Get template variables
   * @access Private
   */
  router.get(
    '/:id/variables',
    requireAuth,
    validateParams(idSchema),
    templateController.getTemplateVariables.bind(templateController)
  );

  return router;
}