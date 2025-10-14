import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { AuthService } from '../services/AuthService';
import { UserService } from '../services/UserService';
import { createLogger, traced } from '@shared/events';
import { authMiddleware } from '../middleware/auth';

const router = Router();
const logger = createLogger('AuthRoutes');

export function createAuthRoutes(authService: AuthService, userService: UserService): Router {
  // Validation middleware
  const validateRegistration = [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
    body('firstName').trim().isLength({ min: 1 }).withMessage('First name is required'),
    body('lastName').trim().isLength({ min: 1 }).withMessage('Last name is required'),
  ];

  const validateLogin = [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ];

  const validatePasswordReset = [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  ];

  const validatePasswordResetConfirm = [
    body('token').notEmpty().withMessage('Reset token is required'),
    body('newPassword')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
  ];

  const validateChangePassword = [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
  ];

  const validateEmailVerification = [
    body('token').notEmpty().withMessage('Verification token is required'),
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

  // Register
  router.post('/register', validateRegistration, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { email, password, firstName, lastName } = req.body;

      // Check if user already exists
      const existingUser = await userService.findByEmail(email);
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: 'User already exists with this email',
        });
      }

      // Create user
      const user = await userService.createUser({
        email,
        password,
        firstName,
        lastName,
      });

      // Login the user
      const authPayload = await authService.login({
        email,
        password,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      // Request email verification
      await authService.requestEmailVerification(user.id);

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: {
          user: {
            id: authPayload.user.id,
            email: authPayload.user.email,
            firstName: authPayload.user.firstName,
            lastName: authPayload.user.lastName,
            role: authPayload.user.role,
            isActive: authPayload.user.isActive,
            emailVerified: authPayload.user.emailVerified,
          },
          tokens: authPayload.tokens,
        },
      });
    } catch (error) {
      logger.error('Registration failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Registration failed',
        error: error.message,
      });
    }
  });

  // Login
  router.post('/login', validateLogin, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;

      const authPayload = await authService.login({
        email,
        password,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          user: {
            id: authPayload.user.id,
            email: authPayload.user.email,
            firstName: authPayload.user.firstName,
            lastName: authPayload.user.lastName,
            role: authPayload.user.role,
            isActive: authPayload.user.isActive,
            emailVerified: authPayload.user.emailVerified,
          },
          tokens: authPayload.tokens,
        },
      });
    } catch (error) {
      logger.error('Login failed', { error: error.message });
      res.status(401).json({
        success: false,
        message: 'Login failed',
        error: error.message,
      });
    }
  });

  // Logout
  router.post('/logout', authMiddleware, async (req: Request, res: Response) => {
    try {
      const sessionId = (req as any).user.sessionId;
      await authService.logout(sessionId);

      res.json({
        success: true,
        message: 'Logout successful',
      });
    } catch (error) {
      logger.error('Logout failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Logout failed',
        error: error.message,
      });
    }
  });

  // Refresh token
  router.post('/refresh', async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        return res.status(400).json({
          success: false,
          message: 'Refresh token is required',
        });
      }

      const tokens = await authService.refreshToken(refreshToken);

      res.json({
        success: true,
        message: 'Token refreshed successfully',
        data: { tokens },
      });
    } catch (error) {
      logger.error('Token refresh failed', { error: error.message });
      res.status(401).json({
        success: false,
        message: 'Token refresh failed',
        error: error.message,
      });
    }
  });

  // Request password reset
  router.post('/password-reset', validatePasswordReset, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { email } = req.body;

      await authService.requestPasswordReset({ email });

      res.json({
        success: true,
        message: 'Password reset email sent if account exists',
      });
    } catch (error) {
      logger.error('Password reset request failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Password reset request failed',
        error: error.message,
      });
    }
  });

  // Confirm password reset
  router.post('/password-reset/confirm', validatePasswordResetConfirm, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { token, newPassword } = req.body;

      await authService.confirmPasswordReset({ token, newPassword });

      res.json({
        success: true,
        message: 'Password reset successful',
      });
    } catch (error) {
      logger.error('Password reset confirmation failed', { error: error.message });
      res.status(400).json({
        success: false,
        message: 'Password reset confirmation failed',
        error: error.message,
      });
    }
  });

  // Change password
  router.post('/password-change', authMiddleware, validateChangePassword, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user.userId;
      const { currentPassword, newPassword } = req.body;

      await authService.changePassword(userId, { currentPassword, newPassword });

      res.json({
        success: true,
        message: 'Password changed successfully',
      });
    } catch (error) {
      logger.error('Password change failed', { error: error.message });
      res.status(400).json({
        success: false,
        message: 'Password change failed',
        error: error.message,
      });
    }
  });

  // Request email verification
  router.post('/email-verification', authMiddleware, async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user.userId;

      await authService.requestEmailVerification(userId);

      res.json({
        success: true,
        message: 'Verification email sent',
      });
    } catch (error) {
      logger.error('Email verification request failed', { error: error.message });
      res.status(400).json({
        success: false,
        message: 'Email verification request failed',
        error: error.message,
      });
    }
  });

  // Verify email
  router.post('/email-verification/confirm', validateEmailVerification, handleValidationErrors, async (req: Request, res: Response) => {
    try {
      const { token } = req.body;

      await authService.verifyEmail({ token });

      res.json({
        success: true,
        message: 'Email verified successfully',
      });
    } catch (error) {
      logger.error('Email verification failed', { error: error.message });
      res.status(400).json({
        success: false,
        message: 'Email verification failed',
        error: error.message,
      });
    }
  });

  // Get current user
  router.get('/me', authMiddleware, async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user.userId;
      const user = await userService.findById(userId);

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
      logger.error('Get current user failed', { error: error.message });
      res.status(500).json({
        success: false,
        message: 'Failed to get current user',
        error: error.message,
      });
    }
  });

  return router;
}

export default router;