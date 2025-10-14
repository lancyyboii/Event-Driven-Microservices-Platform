import { Router } from 'express';
import { UserPreferencesController } from '@/controllers/user-preferences.controller';
import { validateRequest, validateParams } from '@/utils/validation';
import { 
  updateUserPreferencesSchema,
  idSchema
} from '@/utils/validation';
import { authMiddleware, requireAuth } from '@/middleware/auth';
import { rateLimitMiddleware } from '@/middleware/rate-limit';

export function createUserPreferencesRoutes(userPreferencesController: UserPreferencesController): Router {
  const router = Router();

  /**
   * @route GET /preferences
   * @desc Get current user's preferences
   * @access Private
   */
  router.get(
    '/',
    authMiddleware,
    requireAuth,
    userPreferencesController.getUserPreferences.bind(userPreferencesController)
  );

  /**
   * @route PUT /preferences
   * @desc Update current user's preferences
   * @access Private
   */
  router.put(
    '/',
    authMiddleware,
    requireAuth,
    rateLimitMiddleware('preferences-update', 50, 3600), // 50 updates per hour
    validateRequest(updateUserPreferencesSchema),
    userPreferencesController.updateUserPreferences.bind(userPreferencesController)
  );

  /**
   * @route PUT /preferences/contact
   * @desc Update current user's contact information
   * @access Private
   */
  router.put(
    '/contact',
    authMiddleware,
    requireAuth,
    rateLimitMiddleware('contact-update', 20, 3600), // 20 updates per hour
    validateRequest(require('joi').object({
      email: require('joi').string().email(),
      phone: require('joi').string().pattern(/^\+?[1-9]\d{1,14}$/)
    })),
    userPreferencesController.updateContactInfo.bind(userPreferencesController)
  );

  /**
   * @route PUT /preferences/channels
   * @desc Update current user's channel preferences
   * @access Private
   */
  router.put(
    '/channels',
    authMiddleware,
    requireAuth,
    rateLimitMiddleware('channel-update', 30, 3600), // 30 updates per hour
    validateRequest(require('joi').object({
      email: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      }),
      sms: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      }),
      push: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      }),
      inApp: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      })
    })),
    userPreferencesController.updateChannelPreferences.bind(userPreferencesController)
  );

  /**
   * @route POST /preferences/devices
   * @desc Add a device for push notifications
   * @access Private
   */
  router.post(
    '/devices',
    authMiddleware,
    requireAuth,
    rateLimitMiddleware('device-add', 10, 3600), // 10 devices per hour
    validateRequest(require('joi').object({
      token: require('joi').string().required(),
      type: require('joi').string().valid('mobile', 'web', 'desktop').required(),
      platform: require('joi').string().valid('ios', 'android', 'web', 'windows', 'macos', 'linux').required(),
      name: require('joi').string().max(100),
      model: require('joi').string().max(100),
      osVersion: require('joi').string().max(50),
      appVersion: require('joi').string().max(50)
    })),
    userPreferencesController.addDevice.bind(userPreferencesController)
  );

  /**
   * @route DELETE /preferences/devices/:deviceId
   * @desc Remove a device
   * @access Private
   */
  router.delete(
    '/devices/:deviceId',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      deviceId: require('joi').string().required()
    })),
    userPreferencesController.removeDevice.bind(userPreferencesController)
  );

  /**
   * @route POST /preferences/verify
   * @desc Verify contact information
   * @access Private
   */
  router.post(
    '/verify',
    authMiddleware,
    requireAuth,
    rateLimitMiddleware('contact-verify', 10, 3600), // 10 verifications per hour
    validateRequest(require('joi').object({
      type: require('joi').string().valid('email', 'phone').required(),
      token: require('joi').string().required()
    })),
    userPreferencesController.verifyContact.bind(userPreferencesController)
  );

  /**
   * @route GET /preferences/eligibility
   * @desc Check notification eligibility for current user
   * @access Private
   */
  router.get(
    '/eligibility',
    authMiddleware,
    requireAuth,
    validateRequest(require('joi').object({
      type: require('joi').string().valid('email', 'sms', 'push', 'inApp').required(),
      category: require('joi').string()
    })),
    userPreferencesController.checkNotificationEligibility.bind(userPreferencesController)
  );

  // Admin routes for managing other users' preferences
  /**
   * @route GET /preferences/users/:userId
   * @desc Get user preferences by user ID (Admin only)
   * @access Private (Admin)
   */
  router.get(
    '/users/:userId',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required()
    })),
    userPreferencesController.getUserPreferences.bind(userPreferencesController)
  );

  /**
   * @route PUT /preferences/users/:userId
   * @desc Update user preferences by user ID (Admin only)
   * @access Private (Admin)
   */
  router.put(
    '/users/:userId',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required()
    })),
    validateRequest(updateUserPreferencesSchema),
    userPreferencesController.updateUserPreferences.bind(userPreferencesController)
  );

  /**
   * @route PUT /preferences/users/:userId/contact
   * @desc Update user contact information by user ID (Admin only)
   * @access Private (Admin)
   */
  router.put(
    '/users/:userId/contact',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required()
    })),
    validateRequest(require('joi').object({
      email: require('joi').string().email(),
      phone: require('joi').string().pattern(/^\+?[1-9]\d{1,14}$/)
    })),
    userPreferencesController.updateContactInfo.bind(userPreferencesController)
  );

  /**
   * @route PUT /preferences/users/:userId/channels
   * @desc Update user channel preferences by user ID (Admin only)
   * @access Private (Admin)
   */
  router.put(
    '/users/:userId/channels',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required()
    })),
    validateRequest(require('joi').object({
      email: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      }),
      sms: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      }),
      push: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      }),
      inApp: require('joi').object({
        enabled: require('joi').boolean(),
        verified: require('joi').boolean()
      })
    })),
    userPreferencesController.updateChannelPreferences.bind(userPreferencesController)
  );

  /**
   * @route POST /preferences/users/:userId/devices
   * @desc Add device for user by user ID (Admin only)
   * @access Private (Admin)
   */
  router.post(
    '/users/:userId/devices',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required()
    })),
    validateRequest(require('joi').object({
      token: require('joi').string().required(),
      type: require('joi').string().valid('mobile', 'web', 'desktop').required(),
      platform: require('joi').string().valid('ios', 'android', 'web', 'windows', 'macos', 'linux').required(),
      name: require('joi').string().max(100),
      model: require('joi').string().max(100),
      osVersion: require('joi').string().max(50),
      appVersion: require('joi').string().max(50)
    })),
    userPreferencesController.addDevice.bind(userPreferencesController)
  );

  /**
   * @route DELETE /preferences/users/:userId/devices/:deviceId
   * @desc Remove device for user by user ID (Admin only)
   * @access Private (Admin)
   */
  router.delete(
    '/users/:userId/devices/:deviceId',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required(),
      deviceId: require('joi').string().required()
    })),
    userPreferencesController.removeDevice.bind(userPreferencesController)
  );

  /**
   * @route GET /preferences/users/:userId/eligibility
   * @desc Check notification eligibility for user by user ID (Admin only)
   * @access Private (Admin)
   */
  router.get(
    '/users/:userId/eligibility',
    authMiddleware,
    requireAuth,
    validateParams(require('joi').object({
      userId: require('joi').string().required()
    })),
    validateRequest(require('joi').object({
      type: require('joi').string().valid('email', 'sms', 'push', 'inApp').required(),
      category: require('joi').string()
    })),
    userPreferencesController.checkNotificationEligibility.bind(userPreferencesController)
  );

  // Public unsubscribe route (no authentication required)
  /**
   * @route POST /unsubscribe/:token
   * @desc Unsubscribe from notifications using token
   * @access Public
   */
  router.post(
    '/unsubscribe/:token',
    rateLimitMiddleware('unsubscribe', 10, 3600), // 10 unsubscribes per hour per IP
    validateParams(require('joi').object({
      token: require('joi').string().required()
    })),
    validateRequest(require('joi').object({
      categories: require('joi').array().items(require('joi').string())
    })),
    userPreferencesController.unsubscribe.bind(userPreferencesController)
  );

  return router;
}