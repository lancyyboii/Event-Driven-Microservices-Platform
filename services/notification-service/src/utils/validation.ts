import Joi from 'joi';
import { 
  NotificationType, 
  NotificationPriority, 
  NotificationCategory,
  NotificationStatus 
} from '@/models/notification';
import { TemplateStatus } from '@/models/template';

// Common validation schemas
export const commonSchemas = {
  id: Joi.string().uuid().required(),
  email: Joi.string().email().required(),
  phone: Joi.string().pattern(/^\+?[1-9]\d{1,14}$/).required(),
  url: Joi.string().uri().required(),
  language: Joi.string().length(2).pattern(/^[a-z]{2}$/).required(),
  timezone: Joi.string().required(),
  timestamp: Joi.date().iso().required(),
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sortBy: Joi.string().optional(),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc')
  })
};

// Notification validation schemas
export const notificationSchemas = {
  createNotification: Joi.object({
    type: Joi.string().valid(...Object.values(NotificationType)).required(),
    recipients: Joi.array().items(
      Joi.object({
        userId: Joi.string().uuid().optional(),
        email: Joi.string().email().optional(),
        phone: Joi.string().pattern(/^\+?[1-9]\d{1,14}$/).optional(),
        deviceTokens: Joi.array().items(Joi.string()).optional(),
        name: Joi.string().optional(),
        language: Joi.string().length(2).pattern(/^[a-z]{2}$/).optional(),
        timezone: Joi.string().optional(),
        preferences: Joi.object({
          email: Joi.boolean().optional(),
          sms: Joi.boolean().optional(),
          push: Joi.boolean().optional(),
          inApp: Joi.boolean().optional()
        }).optional()
      }).or('userId', 'email', 'phone', 'deviceTokens')
    ).min(1).required(),
    content: Joi.object({
      email: Joi.object({
        subject: Joi.string().max(200).required(),
        htmlBody: Joi.string().optional(),
        textBody: Joi.string().optional(),
        attachments: Joi.array().items(
          Joi.object({
            filename: Joi.string().required(),
            contentType: Joi.string().required(),
            size: Joi.number().positive().max(10485760).required(), // 10MB
            url: Joi.string().uri().optional(),
            content: Joi.binary().optional()
          })
        ).optional(),
        replyTo: Joi.string().email().optional(),
        cc: Joi.array().items(Joi.string().email()).optional(),
        bcc: Joi.array().items(Joi.string().email()).optional()
      }).optional(),
      sms: Joi.object({
        message: Joi.string().max(1600).required(),
        mediaUrls: Joi.array().items(Joi.string().uri()).optional()
      }).optional(),
      push: Joi.object({
        title: Joi.string().max(100).required(),
        body: Joi.string().max(500).required(),
        icon: Joi.string().uri().optional(),
        badge: Joi.number().integer().min(0).optional(),
        sound: Joi.string().optional(),
        data: Joi.object().optional(),
        actions: Joi.array().items(
          Joi.object({
            action: Joi.string().required(),
            title: Joi.string().required(),
            icon: Joi.string().uri().optional()
          })
        ).optional()
      }).optional(),
      inApp: Joi.object({
        title: Joi.string().max(100).required(),
        message: Joi.string().max(500).required(),
        actionUrl: Joi.string().uri().optional(),
        actionText: Joi.string().optional(),
        imageUrl: Joi.string().uri().optional()
      }).optional()
    }).optional(),
    templateId: Joi.string().uuid().optional(),
    templateData: Joi.object().optional(),
    priority: Joi.string().valid(...Object.values(NotificationPriority)).default(NotificationPriority.NORMAL),
    category: Joi.string().valid(...Object.values(NotificationCategory)).default(NotificationCategory.TRANSACTIONAL),
    schedule: Joi.object({
      scheduledFor: Joi.date().iso().min('now').optional(),
      timezone: Joi.string().optional(),
      recurring: Joi.object({
        pattern: Joi.string().valid('daily', 'weekly', 'monthly', 'yearly').required(),
        interval: Joi.number().integer().min(1).required(),
        endDate: Joi.date().iso().min('now').optional(),
        daysOfWeek: Joi.array().items(Joi.number().integer().min(0).max(6)).optional(),
        dayOfMonth: Joi.number().integer().min(1).max(31).optional()
      }).optional()
    }).optional(),
    metadata: Joi.object({
      source: Joi.string().optional(),
      campaign: Joi.string().optional(),
      tags: Joi.array().items(Joi.string()).optional(),
      customData: Joi.object().optional(),
      tracking: Joi.object({
        openTracking: Joi.boolean().optional(),
        clickTracking: Joi.boolean().optional(),
        deliveryTracking: Joi.boolean().optional()
      }).optional()
    }).optional(),
    webhookUrl: Joi.string().uri().optional(),
    webhookEvents: Joi.array().items(
      Joi.string().valid(...Object.values(NotificationStatus))
    ).optional()
  }).xor('content', 'templateId'),

  updateNotification: Joi.object({
    status: Joi.string().valid(...Object.values(NotificationStatus)).optional(),
    content: Joi.object({
      email: Joi.object({
        subject: Joi.string().max(200).optional(),
        htmlBody: Joi.string().optional(),
        textBody: Joi.string().optional(),
        replyTo: Joi.string().email().optional()
      }).optional(),
      sms: Joi.object({
        message: Joi.string().max(1600).optional()
      }).optional(),
      push: Joi.object({
        title: Joi.string().max(100).optional(),
        body: Joi.string().max(500).optional(),
        icon: Joi.string().uri().optional(),
        badge: Joi.number().integer().min(0).optional(),
        sound: Joi.string().optional(),
        data: Joi.object().optional()
      }).optional(),
      inApp: Joi.object({
        title: Joi.string().max(100).optional(),
        message: Joi.string().max(500).optional(),
        actionUrl: Joi.string().uri().optional(),
        actionText: Joi.string().optional(),
        imageUrl: Joi.string().uri().optional()
      }).optional()
    }).optional(),
    schedule: Joi.object({
      scheduledFor: Joi.date().iso().min('now').optional(),
      timezone: Joi.string().optional()
    }).optional(),
    metadata: Joi.object({
      source: Joi.string().optional(),
      campaign: Joi.string().optional(),
      tags: Joi.array().items(Joi.string()).optional(),
      customData: Joi.object().optional()
    }).optional()
  }).min(1)
};

// Template validation schemas
export const templateSchemas = {
  createTemplate: Joi.object({
    name: Joi.string().min(1).max(100).required(),
    type: Joi.array().items(
      Joi.string().valid(...Object.values(NotificationType))
    ).min(1).required(),
    category: Joi.string().valid(...Object.values(NotificationCategory)).required(),
    defaultLanguage: Joi.string().length(2).pattern(/^[a-z]{2}$/).required(),
    localizations: Joi.array().items(
      Joi.object({
        language: Joi.string().length(2).pattern(/^[a-z]{2}$/).required(),
        content: Joi.object({
          email: Joi.object({
            subject: Joi.string().max(200).required(),
            htmlBody: Joi.string().optional(),
            textBody: Joi.string().optional(),
            preheader: Joi.string().max(100).optional()
          }).optional(),
          sms: Joi.object({
            message: Joi.string().max(1600).required()
          }).optional(),
          push: Joi.object({
            title: Joi.string().max(100).required(),
            body: Joi.string().max(500).required(),
            icon: Joi.string().uri().optional(),
            sound: Joi.string().optional(),
            badge: Joi.number().integer().min(0).optional()
          }).optional(),
          inApp: Joi.object({
            title: Joi.string().max(100).required(),
            message: Joi.string().max(500).required(),
            actionText: Joi.string().optional(),
            actionUrl: Joi.string().uri().optional()
          }).optional()
        }).required()
      })
    ).min(1).required(),
    variables: Joi.array().items(
      Joi.object({
        name: Joi.string().pattern(/^[a-zA-Z_][a-zA-Z0-9_]*$/).required(),
        type: Joi.string().valid('string', 'number', 'boolean', 'date', 'array', 'object').required(),
        required: Joi.boolean().required(),
        defaultValue: Joi.any().optional(),
        description: Joi.string().optional(),
        validation: Joi.object({
          pattern: Joi.string().optional(),
          minLength: Joi.number().integer().min(0).optional(),
          maxLength: Joi.number().integer().min(0).optional(),
          min: Joi.number().optional(),
          max: Joi.number().optional()
        }).optional()
      })
    ).optional(),
    metadata: Joi.object({
      tags: Joi.array().items(Joi.string()).optional(),
      description: Joi.string().max(500).optional()
    }).optional()
  }),

  updateTemplate: Joi.object({
    name: Joi.string().min(1).max(100).optional(),
    type: Joi.array().items(
      Joi.string().valid(...Object.values(NotificationType))
    ).min(1).optional(),
    category: Joi.string().valid(...Object.values(NotificationCategory)).optional(),
    status: Joi.string().valid(...Object.values(TemplateStatus)).optional(),
    localizations: Joi.array().items(
      Joi.object({
        language: Joi.string().length(2).pattern(/^[a-z]{2}$/).required(),
        content: Joi.object().required()
      })
    ).optional(),
    variables: Joi.array().items(
      Joi.object({
        name: Joi.string().pattern(/^[a-zA-Z_][a-zA-Z0-9_]*$/).required(),
        type: Joi.string().valid('string', 'number', 'boolean', 'date', 'array', 'object').required(),
        required: Joi.boolean().required(),
        defaultValue: Joi.any().optional(),
        description: Joi.string().optional()
      })
    ).optional(),
    metadata: Joi.object({
      tags: Joi.array().items(Joi.string()).optional(),
      description: Joi.string().max(500).optional()
    }).optional()
  }).min(1)
};

// User preferences validation schemas
export const userPreferencesSchemas = {
  updateUserPreferences: Joi.object({
    language: Joi.string().length(2).pattern(/^[a-z]{2}$/).optional(),
    timezone: Joi.string().optional(),
    locale: Joi.string().optional(),
    contactInfo: Joi.object({
      email: Joi.string().email().optional(),
      phone: Joi.string().pattern(/^\+?[1-9]\d{1,14}$/).optional()
    }).optional(),
    preferences: Joi.object().pattern(
      Joi.string().valid(...Object.values(NotificationType)),
      Joi.object().pattern(
        Joi.string().valid(...Object.values(NotificationCategory)),
        Joi.object({
          enabled: Joi.boolean().optional(),
          quietHours: Joi.object({
            enabled: Joi.boolean().required(),
            startTime: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
            endTime: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
            timezone: Joi.string().required()
          }).optional(),
          frequency: Joi.object({
            immediate: Joi.boolean().required(),
            digest: Joi.boolean().required(),
            digestFrequency: Joi.string().valid('daily', 'weekly', 'monthly').optional(),
            digestTime: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional()
          }).optional()
        })
      )
    ).optional(),
    globalSettings: Joi.object({
      enabled: Joi.boolean().optional(),
      doNotDisturb: Joi.boolean().optional(),
      doNotDisturbSchedule: Joi.object({
        enabled: Joi.boolean().required(),
        startTime: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        endTime: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).required(),
        timezone: Joi.string().required(),
        daysOfWeek: Joi.array().items(Joi.number().integer().min(0).max(6)).required()
      }).optional()
    }).optional(),
    subscriptions: Joi.object({
      newsletters: Joi.boolean().optional(),
      productUpdates: Joi.boolean().optional(),
      securityAlerts: Joi.boolean().optional(),
      marketingEmails: Joi.boolean().optional(),
      smsAlerts: Joi.boolean().optional(),
      pushNotifications: Joi.boolean().optional()
    }).optional()
  }).min(1),

  addDevice: Joi.object({
    type: Joi.string().valid('mobile', 'desktop', 'tablet', 'web').required(),
    platform: Joi.string().required(),
    token: Joi.string().optional(),
    name: Joi.string().optional()
  })
};

// Webhook validation schemas
export const webhookSchemas = {
  webhookPayload: Joi.object({
    event: Joi.string().required(),
    timestamp: Joi.date().iso().required(),
    data: Joi.object({
      notificationId: Joi.string().uuid().required(),
      userId: Joi.string().uuid().required(),
      type: Joi.string().valid(...Object.values(NotificationType)).required(),
      status: Joi.string().valid(...Object.values(NotificationStatus)).required(),
      metadata: Joi.object().optional()
    }).required(),
    signature: Joi.string().required()
  })
};

// Validation helper functions
export class ValidationHelper {
  static validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  static validatePhone(phone: string): boolean {
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    return phoneRegex.test(phone);
  }

  static validateUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  static validateUuid(uuid: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  }

  static validateLanguageCode(code: string): boolean {
    const languageRegex = /^[a-z]{2}$/;
    return languageRegex.test(code);
  }

  static validateTimezone(timezone: string): boolean {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });
      return true;
    } catch {
      return false;
    }
  }

  static validateTime(time: string): boolean {
    const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
    return timeRegex.test(time);
  }

  static validateFileSize(size: number, maxSize: number = 10485760): boolean {
    return size > 0 && size <= maxSize;
  }

  static validateContentType(contentType: string, allowedTypes: string[] = []): boolean {
    if (allowedTypes.length === 0) {
      return true;
    }
    return allowedTypes.some(type => contentType.startsWith(type));
  }

  static sanitizeHtml(html: string): string {
    // Basic HTML sanitization - in production, use a proper library like DOMPurify
    return html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '');
  }

  static validateTemplateVariables(template: string, variables: Record<string, any>): {
    isValid: boolean;
    missingVariables: string[];
    invalidVariables: string[];
  } {
    const variableRegex = /\{\{([^}]+)\}\}/g;
    const templateVariables = new Set<string>();
    let match;

    while ((match = variableRegex.exec(template)) !== null) {
      templateVariables.add(match[1].trim());
    }

    const missingVariables: string[] = [];
    const invalidVariables: string[] = [];

    for (const variable of templateVariables) {
      if (!(variable in variables)) {
        missingVariables.push(variable);
      }
    }

    for (const [key, value] of Object.entries(variables)) {
      if (!templateVariables.has(key)) {
        invalidVariables.push(key);
      }
    }

    return {
      isValid: missingVariables.length === 0,
      missingVariables,
      invalidVariables
    };
  }

  static validateCronExpression(expression: string): boolean {
    const cronRegex = /^(\*|([0-9]|1[0-9]|2[0-9]|3[0-9]|4[0-9]|5[0-9])|\*\/([0-9]|1[0-9]|2[0-9]|3[0-9]|4[0-9]|5[0-9])) (\*|([0-9]|1[0-9]|2[0-3])|\*\/([0-9]|1[0-9]|2[0-3])) (\*|([1-9]|1[0-9]|2[0-9]|3[0-1])|\*\/([1-9]|1[0-9]|2[0-9]|3[0-1])) (\*|([1-9]|1[0-2])|\*\/([1-9]|1[0-2])) (\*|([0-6])|\*\/([0-6]))$/;
    return cronRegex.test(expression);
  }

  static validateJsonWebToken(token: string): boolean {
    const jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
    return jwtRegex.test(token);
  }

  static validateBase64(str: string): boolean {
    try {
      return btoa(atob(str)) === str;
    } catch {
      return false;
    }
  }
}

// Custom validation middleware
export function validateRequest(schema: Joi.ObjectSchema) {
  return (req: any, res: any, next: any) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      allowUnknown: false,
      stripUnknown: true
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }));

      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors
      });
    }

    req.body = value;
    next();
  };
}

// Query parameter validation middleware
export function validateQuery(schema: Joi.ObjectSchema) {
  return (req: any, res: any, next: any) => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      allowUnknown: false,
      stripUnknown: true
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }));

      return res.status(400).json({
        success: false,
        error: 'Query validation failed',
        details: errors
      });
    }

    req.query = value;
    next();
  };
}

// Parameter validation middleware
export function validateParams(schema: Joi.ObjectSchema) {
  return (req: any, res: any, next: any) => {
    const { error, value } = schema.validate(req.params, {
      abortEarly: false,
      allowUnknown: false,
      stripUnknown: true
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }));

      return res.status(400).json({
        success: false,
        error: 'Parameter validation failed',
        details: errors
      });
    }

    req.params = value;
    next();
  };
}