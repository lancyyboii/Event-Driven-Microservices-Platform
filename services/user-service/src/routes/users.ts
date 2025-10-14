import { Router, Request, Response, NextFunction } from 'express';
import { body, query, param, validationResult } from 'express-validator';
import { UserService } from '../services/UserService';
import { AuthService } from '../services/AuthService';
import { UserRole } from '@prisma/client';
import { createLogger } from '@shared/events';
import { authMiddleware, requireRole } from '../middleware/auth';

const router = Router();
const logger = createLogger('UserRoutes');

export function createUserRoutes(userService: UserService, authService: AuthService): Router {
  // Validation middleware
  const validateUpdateUser = [
    body('firstName').optional().trim().isLength({ min: 1 }).withMessage('First name cannot be empty'),
    body('lastName').optional().trim().isLength({ min: 1 }).withMessage('Last name cannot be empty'),
    body('role').optional().isIn(Object.values(UserRole)).withMessage('Invalid role'),
    body('isActive').optional().isBoolean().withMessage('isActive must be a boolean'),
  ];

  const validateUpdateProfile = [
    body('dateOfBirth').optional().isISO8601().withMessage('Invalid date format'),
    body('phoneNumber').optional().isMobilePhone('any').withMessage('Invalid phone number'),
    body('avatar').optional().isURL().withMessage('Avatar must be a valid URL'),
    body('bio').optional().isLength({ max: 500 }).withMessage('Bio cannot exceed 500 characters'),
    body('address').optional().trim().isLength({ max: 200 }).withMessage('Address cannot exceed 200 characters'),
    body('city').optional().trim().isLength({ max: 100 }).withMessage('City cannot exceed 100 characters'),
    body('state').optional().trim().isLength({ max: 100 }).withMessage('State cannot exceed 100 characters'),
    body('zipCode').optional().trim().isLength({ max: 20 }).withMessage('Zip code cannot exceed 20 characters'),
    body('country').optional().trim().isLength({ max: 100 }).withMessage('Country cannot exceed 100 characters'),
    body('language').optional().isLength({ min: 2, max: 5 }).withMessage('Language must be 2-5 characters'),
    body('timezone').optional().trim().isLength({ max: 50 }).withMessage('Timezone cannot exceed 50 characters'),
    body('currency').optional().isLength({ min: 3, max: 3 }).withMessage('Currency must be 3 characters'),
    body('emailNotifications').optional().isBoolean().withMessage('emailNotifications must be a boolean'),
    body('smsNotifications').optional().isBoolean().withMessage('smsNotifications must be a boolean'),
    body('marketingEmails').optional().isBoolean().withMessage('marketingEmails must be a boolean'),
  ];

  const validateUsersQuery = [
    query('role').optional().isIn(Object.values(UserRole)).withMessage('Invalid role'),
    query('isActive').optional().isBoolean().withMessage('isActive must be a boolean'),
    query('search').optional().trim().isLength({ min: 1 }).withMessage('Search term cannot be empty'),
    query('createdAfter').optional().isISO8601().withMessage('Invalid date format'),
    query('createdBefore').optional().isISO8601().withMessage('Invalid date format'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('sortBy').optional().isIn(['createdAt', 'updatedAt', 'firstName', 'lastName', 'email']).withMessage('Invalid sort field'),
    query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc'),
  ];

  const validateUserId = [
    param('id').isUUID().withMessage('Invalid user ID format'),
  ];

  const validateSessionId = [
    param('sessionId').isUUID().withMessage('Invalid session ID format'),
  ];

  // Helper function to handle validation errors
  const handleValidationErrors = (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array(),
      });
    }
    next();
  };

  // Get all users (admin only)
  router.get('/', authMiddleware, requireRole([UserRole.ADMIN]), validateUsersQuery, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const filter: any = {};
      const pagination: any = {};

      // Build filter
      if (req.query.role) filter.role = req.query.role as UserRole;
      if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
      if (req.query.search) filter.search = req.query.search as string;
      if (req.query.createdAfter) filter.createdAfter = new Date(req.query.createdAfter as string);
      if (req.query.createdBefore) filter.createdBefore = new Date(req.query.createdBefore as string);

      // Build pagination
      if (req.query.page) pagination.page = parseInt(req.query.page as string);
      if (req.query.limit) pagination.limit = parseInt(req.query.limit as string);
      if (req.query.sortBy) pagination.sortBy = req.query.sortBy as string;
      if (req.query.sortOrder) pagination.sortOrder = req.query.sortOrder as 'asc' | 'desc';

      const result = await userService.findMany(filter, pagination);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Get users failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to get users',
        error: error.message,
      });
    }
  });

  // Get user by ID
  router.get('/:id', authMiddleware, validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;
      const currentUserRole = (req as any).user.role;

      // Users can only view their own profile unless they're admin
      if (id !== currentUserId && currentUserRole !== UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      const user = await userService.findById(id);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      res.json({
        success: true,
        data: {
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            isActive: user.isActive,
            emailVerified: user.emailVerified,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            profile: user.profile,
          },
        },
      });
    } catch (error) {
      logger.error('Get user failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to get user',
        error: error.message,
      });
    }
  });

  // Update user
  router.put('/:id', authMiddleware, validateUserId, validateUpdateUser, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;
      const currentUserRole = (req as any).user.role;

      // Users can only update their own profile unless they're admin
      if (id !== currentUserId && currentUserRole !== UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      // Only admins can change role and isActive
      if (currentUserRole !== UserRole.ADMIN) {
        delete req.body.role;
        delete req.body.isActive;
      }

      const user = await userService.updateUser(id, req.body, currentUserId);

      res.json({
        success: true,
        message: 'User updated successfully',
        data: {
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            isActive: user.isActive,
            emailVerified: user.emailVerified,
            updatedAt: user.updatedAt,
          },
        },
      });
    } catch (error) {
      logger.error('Update user failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to update user',
        error: error.message,
      });
    }
  });

  // Update user profile
  router.put('/:id/profile', authMiddleware, validateUserId, validateUpdateProfile, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;
      const currentUserRole = (req as any).user.role;

      // Users can only update their own profile unless they're admin
      if (id !== currentUserId && currentUserRole !== UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      const profile = await userService.updateUserProfile(id, req.body);

      res.json({
        success: true,
        message: 'Profile updated successfully',
        data: { profile },
      });
    } catch (error) {
      logger.error('Update profile failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to update profile',
        error: error.message,
      });
    }
  });

  // Activate user (admin only)
  router.post('/:id/activate', authMiddleware, requireRole([UserRole.ADMIN]), validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;

      const user = await userService.activateUser(id, currentUserId);

      res.json({
        success: true,
        message: 'User activated successfully',
        data: {
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            isActive: user.isActive,
          },
        },
      });
    } catch (error) {
      logger.error('Activate user failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to activate user',
        error: error.message,
      });
    }
  });

  // Deactivate user (admin only)
  router.post('/:id/deactivate', authMiddleware, requireRole([UserRole.ADMIN]), validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;

      const user = await userService.deactivateUser(id, currentUserId);

      res.json({
        success: true,
        message: 'User deactivated successfully',
        data: {
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            isActive: user.isActive,
          },
        },
      });
    } catch (error) {
      logger.error('Deactivate user failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to deactivate user',
        error: error.message,
      });
    }
  });

  // Delete user (admin only)
  router.delete('/:id', authMiddleware, requireRole([UserRole.ADMIN]), validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;

      await userService.deleteUser(id, currentUserId);

      res.json({
        success: true,
        message: 'User deleted successfully',
      });
    } catch (error) {
      logger.error('Delete user failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to delete user',
        error: error.message,
      });
    }
  });

  // Get user sessions
  router.get('/:id/sessions', authMiddleware, validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;
      const currentUserRole = (req as any).user.role;

      // Users can only view their own sessions unless they're admin
      if (id !== currentUserId && currentUserRole !== UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      const sessions = await userService.getUserSessions(id);

      res.json({
        success: true,
        data: { sessions },
      });
    } catch (error) {
      logger.error('Get user sessions failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to get user sessions',
        error: error.message,
      });
    }
  });

  // Terminate session
  router.delete('/:id/sessions/:sessionId', authMiddleware, validateUserId, validateSessionId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id, sessionId } = req.params;
      const currentUserId = (req as any).user.userId;
      const currentUserRole = (req as any).user.role;

      // Users can only terminate their own sessions unless they're admin
      if (id !== currentUserId && currentUserRole !== UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      await userService.terminateSession(id, sessionId);

      res.json({
        success: true,
        message: 'Session terminated successfully',
      });
    } catch (error) {
      logger.error('Terminate session failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to terminate session',
        error: error.message,
      });
    }
  });

  // Terminate all sessions
  router.delete('/:id/sessions', authMiddleware, validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = (req as any).user.userId;
      const currentUserRole = (req as any).user.role;

      // Users can only terminate their own sessions unless they're admin
      if (id !== currentUserId && currentUserRole !== UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      await userService.terminateAllSessions(id);

      res.json({
        success: true,
        message: 'All sessions terminated successfully',
      });
    } catch (error) {
      logger.error('Terminate all sessions failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to terminate all sessions',
        error: error.message,
      });
    }
  });

  // Get user audit logs (admin only)
  router.get('/:id/audit-logs', authMiddleware, requireRole([UserRole.ADMIN]), validateUserId, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;

      const auditLogs = await userService.getUserAuditLogs(id, limit);

      res.json({
        success: true,
        data: { auditLogs },
      });
    } catch (error) {
      logger.error('Get audit logs failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to get audit logs',
        error: error.message,
      });
    }
  });

  return router;
}

export default router;