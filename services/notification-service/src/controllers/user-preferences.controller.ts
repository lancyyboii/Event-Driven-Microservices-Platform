import { Request, Response } from 'express';
import { logger } from '@/utils/logger';
import { 
  UpdateUserPreferencesRequest,
  AuthenticatedRequest,
  ApiResponse
} from '@/types';
import { UserPreferencesModel } from '@/models/user-preferences';
import { ValidationHelper } from '@/utils/validation';

export class UserPreferencesController {
  private userPreferencesModel: UserPreferencesModel;

  constructor(userPreferencesModel: UserPreferencesModel) {
    this.userPreferencesModel = userPreferencesModel;
  }

  async getUserPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;

      // Non-admin users can only access their own preferences
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only access your own preferences'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Getting user preferences', { userId, requestedBy: req.user?.id });

      const preferences = await this.userPreferencesModel.findByUserId(userId);
      
      if (!preferences) {
        // Create default preferences if they don't exist
        const defaultPreferences = await this.userPreferencesModel.create({
          userId,
          categoryPreferences: {},
          channelPreferences: {
            email: { enabled: true, verified: false },
            sms: { enabled: false, verified: false },
            push: { enabled: true, verified: false },
            inApp: { enabled: true, verified: true }
          },
          contactInfo: {},
          devices: [],
          globalSettings: {
            doNotDisturb: false,
            timezone: 'UTC',
            language: 'en'
          }
        });

        const response: ApiResponse<any> = {
          success: true,
          data: defaultPreferences,
          message: 'Default user preferences created and retrieved successfully'
        };
        res.status(201).json(response);
        return;
      }

      const response: ApiResponse<any> = {
        success: true,
        data: preferences,
        message: 'User preferences retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get user preferences', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve user preferences'
      };

      res.status(500).json(response);
    }
  }

  async updateUserPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const updates: UpdateUserPreferencesRequest = req.body;

      // Non-admin users can only update their own preferences
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only update your own preferences'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Updating user preferences', { 
        userId, 
        requestedBy: req.user?.id,
        updates: Object.keys(updates)
      });

      // Validate contact information if provided
      if (updates.contactInfo) {
        if (updates.contactInfo.email && !ValidationHelper.isValidEmail(updates.contactInfo.email)) {
          const response: ApiResponse<null> = {
            success: false,
            error: 'Invalid email address',
            message: 'Please provide a valid email address'
          };
          res.status(400).json(response);
          return;
        }

        if (updates.contactInfo.phone && !ValidationHelper.isValidPhoneNumber(updates.contactInfo.phone)) {
          const response: ApiResponse<null> = {
            success: false,
            error: 'Invalid phone number',
            message: 'Please provide a valid phone number'
          };
          res.status(400).json(response);
          return;
        }
      }

      // Validate timezone if provided
      if (updates.globalSettings?.timezone && !ValidationHelper.isValidTimezone(updates.globalSettings.timezone)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid timezone',
          message: 'Please provide a valid timezone'
        };
        res.status(400).json(response);
        return;
      }

      // Validate language if provided
      if (updates.globalSettings?.language && !ValidationHelper.isValidLanguageCode(updates.globalSettings.language)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid language code',
          message: 'Please provide a valid language code'
        };
        res.status(400).json(response);
        return;
      }

      const updatedPreferences = await this.userPreferencesModel.updatePreferences(userId, updates);

      const response: ApiResponse<any> = {
        success: true,
        data: updatedPreferences,
        message: 'User preferences updated successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to update user preferences', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id,
        updates: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to update user preferences'
      };

      res.status(400).json(response);
    }
  }

  async updateContactInfo(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const { email, phone } = req.body;

      // Non-admin users can only update their own contact info
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only update your own contact information'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Updating contact info', { 
        userId, 
        requestedBy: req.user?.id,
        hasEmail: !!email,
        hasPhone: !!phone
      });

      // Validate email if provided
      if (email && !ValidationHelper.isValidEmail(email)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid email address',
          message: 'Please provide a valid email address'
        };
        res.status(400).json(response);
        return;
      }

      // Validate phone if provided
      if (phone && !ValidationHelper.isValidPhoneNumber(phone)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid phone number',
          message: 'Please provide a valid phone number'
        };
        res.status(400).json(response);
        return;
      }

      const contactInfo: any = {};
      if (email !== undefined) contactInfo.email = email;
      if (phone !== undefined) contactInfo.phone = phone;

      const updatedPreferences = await this.userPreferencesModel.updateContactInfo(userId, contactInfo);

      const response: ApiResponse<any> = {
        success: true,
        data: updatedPreferences,
        message: 'Contact information updated successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to update contact info', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to update contact information'
      };

      res.status(400).json(response);
    }
  }

  async updateChannelPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const channelPreferences = req.body;

      // Non-admin users can only update their own channel preferences
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only update your own channel preferences'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Updating channel preferences', { 
        userId, 
        requestedBy: req.user?.id,
        channels: Object.keys(channelPreferences)
      });

      const updatedPreferences = await this.userPreferencesModel.updateChannelPreferences(
        userId, 
        channelPreferences
      );

      const response: ApiResponse<any> = {
        success: true,
        data: updatedPreferences,
        message: 'Channel preferences updated successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to update channel preferences', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to update channel preferences'
      };

      res.status(400).json(response);
    }
  }

  async addDevice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const deviceInfo = req.body;

      // Non-admin users can only add devices to their own account
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only add devices to your own account'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Adding device', { 
        userId, 
        requestedBy: req.user?.id,
        deviceType: deviceInfo.type,
        platform: deviceInfo.platform
      });

      // Validate required fields
      if (!deviceInfo.token || !deviceInfo.type || !deviceInfo.platform) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required fields',
          message: 'Device token, type, and platform are required'
        };
        res.status(400).json(response);
        return;
      }

      const updatedPreferences = await this.userPreferencesModel.addDevice(userId, deviceInfo);

      const response: ApiResponse<any> = {
        success: true,
        data: updatedPreferences,
        message: 'Device added successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to add device', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to add device'
      };

      res.status(400).json(response);
    }
  }

  async removeDevice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const { deviceId } = req.params;

      // Non-admin users can only remove devices from their own account
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only remove devices from your own account'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Removing device', { 
        userId, 
        deviceId,
        requestedBy: req.user?.id
      });

      const updatedPreferences = await this.userPreferencesModel.removeDevice(userId, deviceId);

      const response: ApiResponse<any> = {
        success: true,
        data: updatedPreferences,
        message: 'Device removed successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to remove device', {
        error,
        userId: req.params.userId,
        deviceId: req.params.deviceId,
        requestedBy: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to remove device'
      };

      res.status(400).json(response);
    }
  }

  async verifyContact(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const { type, token } = req.body;

      // Non-admin users can only verify their own contact information
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only verify your own contact information'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Verifying contact', { 
        userId, 
        type,
        requestedBy: req.user?.id
      });

      if (!type || !token) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required fields',
          message: 'Contact type and verification token are required'
        };
        res.status(400).json(response);
        return;
      }

      const isValid = await this.userPreferencesModel.verifyContact(userId, type, token);

      if (!isValid) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid verification token',
          message: 'The verification token is invalid or has expired'
        };
        res.status(400).json(response);
        return;
      }

      const response: ApiResponse<null> = {
        success: true,
        data: null,
        message: 'Contact verified successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to verify contact', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to verify contact'
      };

      res.status(500).json(response);
    }
  }

  async unsubscribe(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.params;
      const { categories } = req.body;

      logger.info('Processing unsubscribe request', { 
        token: token.substring(0, 8) + '...',
        categories
      });

      if (!token) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing unsubscribe token',
          message: 'Unsubscribe token is required'
        };
        res.status(400).json(response);
        return;
      }

      const preferences = await this.userPreferencesModel.findByUnsubscribeToken(token);

      if (!preferences) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid unsubscribe token',
          message: 'The unsubscribe token is invalid or has expired'
        };
        res.status(400).json(response);
        return;
      }

      // Update preferences to disable specified categories or all notifications
      const updates: any = {};
      
      if (categories && Array.isArray(categories)) {
        // Disable specific categories
        updates.categoryPreferences = { ...preferences.categoryPreferences };
        categories.forEach(category => {
          updates.categoryPreferences[category] = {
            ...updates.categoryPreferences[category],
            enabled: false
          };
        });
      } else {
        // Disable all email notifications
        updates.channelPreferences = {
          ...preferences.channelPreferences,
          email: {
            ...preferences.channelPreferences.email,
            enabled: false
          }
        };
      }

      await this.userPreferencesModel.updatePreferences(preferences.userId, updates);

      const response: ApiResponse<null> = {
        success: true,
        data: null,
        message: 'Successfully unsubscribed from notifications'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to process unsubscribe', {
        error,
        token: req.params.token?.substring(0, 8) + '...',
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to process unsubscribe request'
      };

      res.status(500).json(response);
    }
  }

  async checkNotificationEligibility(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.userId || req.user?.id;
      const { type, category } = req.query;

      // Non-admin users can only check their own eligibility
      if (req.user?.role !== 'admin' && userId !== req.user?.id) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Access denied',
          message: 'You can only check your own notification eligibility'
        };
        res.status(403).json(response);
        return;
      }

      logger.info('Checking notification eligibility', { 
        userId, 
        type,
        category,
        requestedBy: req.user?.id
      });

      if (!type) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing notification type',
          message: 'Notification type is required'
        };
        res.status(400).json(response);
        return;
      }

      const isEligible = await this.userPreferencesModel.canReceiveNotification(
        userId,
        type as string,
        category as string
      );

      const response: ApiResponse<any> = {
        success: true,
        data: { eligible: isEligible },
        message: 'Notification eligibility checked successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to check notification eligibility', {
        error,
        userId: req.params.userId,
        requestedBy: req.user?.id,
        query: req.query
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to check notification eligibility'
      };

      res.status(500).json(response);
    }
  }
}