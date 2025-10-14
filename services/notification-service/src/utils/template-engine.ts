import Handlebars from 'handlebars';
import moment from 'moment';
import { logger } from './logger';
import { ValidationHelper } from './validation';
import { Template, TemplateVariable } from '@/models/template';
import { NotificationType } from '@/models/notification';

export interface TemplateContext {
  user?: {
    id: string;
    name: string;
    email: string;
    firstName?: string;
    lastName?: string;
    avatar?: string;
    preferences?: Record<string, any>;
  };
  data?: Record<string, any>;
  metadata?: {
    timestamp: string;
    source: string;
    campaign?: string;
    locale: string;
    timezone: string;
  };
  urls?: {
    unsubscribe?: string;
    preferences?: string;
    website?: string;
    support?: string;
  };
}

export interface RenderResult {
  success: boolean;
  content?: string;
  error?: string;
  missingVariables?: string[];
}

export class TemplateEngine {
  private handlebars: typeof Handlebars;
  private compiledTemplates: Map<string, HandlebarsTemplateDelegate>;
  private helpers: Map<string, Handlebars.HelperDelegate>;

  constructor() {
    this.handlebars = Handlebars.create();
    this.compiledTemplates = new Map();
    this.helpers = new Map();
    this.registerDefaultHelpers();
  }

  private registerDefaultHelpers(): void {
    // Date and time helpers
    this.registerHelper('formatDate', (date: string | Date, format: string = 'YYYY-MM-DD') => {
      return moment(date).format(format);
    });

    this.registerHelper('formatDateTime', (date: string | Date, format: string = 'YYYY-MM-DD HH:mm:ss') => {
      return moment(date).format(format);
    });

    this.registerHelper('fromNow', (date: string | Date) => {
      return moment(date).fromNow();
    });

    this.registerHelper('addDays', (date: string | Date, days: number) => {
      return moment(date).add(days, 'days').toISOString();
    });

    // String helpers
    this.registerHelper('uppercase', (str: string) => {
      return str ? str.toUpperCase() : '';
    });

    this.registerHelper('lowercase', (str: string) => {
      return str ? str.toLowerCase() : '';
    });

    this.registerHelper('capitalize', (str: string) => {
      return str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : '';
    });

    this.registerHelper('truncate', (str: string, length: number = 100, suffix: string = '...') => {
      if (!str || str.length <= length) return str;
      return str.substring(0, length) + suffix;
    });

    this.registerHelper('stripHtml', (str: string) => {
      return str ? str.replace(/<[^>]*>/g, '') : '';
    });

    // Number helpers
    this.registerHelper('formatNumber', (num: number, decimals: number = 2) => {
      return num ? num.toFixed(decimals) : '0';
    });

    this.registerHelper('formatCurrency', (amount: number, currency: string = 'USD') => {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency
      }).format(amount || 0);
    });

    this.registerHelper('formatPercent', (value: number, decimals: number = 1) => {
      return `${((value || 0) * 100).toFixed(decimals)}%`;
    });

    // Conditional helpers
    this.registerHelper('eq', (a: any, b: any) => a === b);
    this.registerHelper('ne', (a: any, b: any) => a !== b);
    this.registerHelper('gt', (a: number, b: number) => a > b);
    this.registerHelper('gte', (a: number, b: number) => a >= b);
    this.registerHelper('lt', (a: number, b: number) => a < b);
    this.registerHelper('lte', (a: number, b: number) => a <= b);
    this.registerHelper('and', (a: any, b: any) => a && b);
    this.registerHelper('or', (a: any, b: any) => a || b);
    this.registerHelper('not', (a: any) => !a);

    // Array helpers
    this.registerHelper('length', (arr: any[]) => {
      return Array.isArray(arr) ? arr.length : 0;
    });

    this.registerHelper('join', (arr: any[], separator: string = ', ') => {
      return Array.isArray(arr) ? arr.join(separator) : '';
    });

    this.registerHelper('first', (arr: any[]) => {
      return Array.isArray(arr) && arr.length > 0 ? arr[0] : null;
    });

    this.registerHelper('last', (arr: any[]) => {
      return Array.isArray(arr) && arr.length > 0 ? arr[arr.length - 1] : null;
    });

    // URL helpers
    this.registerHelper('urlEncode', (str: string) => {
      return encodeURIComponent(str || '');
    });

    this.registerHelper('urlDecode', (str: string) => {
      return decodeURIComponent(str || '');
    });

    // Utility helpers
    this.registerHelper('default', (value: any, defaultValue: any) => {
      return value !== null && value !== undefined && value !== '' ? value : defaultValue;
    });

    this.registerHelper('json', (obj: any) => {
      return JSON.stringify(obj);
    });

    this.registerHelper('base64Encode', (str: string) => {
      return Buffer.from(str || '').toString('base64');
    });

    this.registerHelper('base64Decode', (str: string) => {
      return Buffer.from(str || '', 'base64').toString('utf8');
    });

    // Notification-specific helpers
    this.registerHelper('unsubscribeUrl', (userId: string, notificationType: string, baseUrl: string) => {
      return `${baseUrl}/unsubscribe?user=${userId}&type=${notificationType}`;
    });

    this.registerHelper('preferencesUrl', (userId: string, baseUrl: string) => {
      return `${baseUrl}/preferences?user=${userId}`;
    });

    this.registerHelper('trackingPixel', (notificationId: string, baseUrl: string) => {
      return `${baseUrl}/track/open?id=${notificationId}`;
    });

    this.registerHelper('trackingUrl', (notificationId: string, originalUrl: string, baseUrl: string) => {
      return `${baseUrl}/track/click?id=${notificationId}&url=${encodeURIComponent(originalUrl)}`;
    });

    // Localization helpers
    this.registerHelper('t', (key: string, options: any) => {
      // Simple translation helper - in production, integrate with i18n library
      const translations = options.data?.root?.translations || {};
      return translations[key] || key;
    });

    this.registerHelper('formatDateLocale', (date: string | Date, locale: string = 'en-US') => {
      return new Date(date).toLocaleDateString(locale);
    });

    this.registerHelper('formatCurrencyLocale', (amount: number, currency: string = 'USD', locale: string = 'en-US') => {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currency
      }).format(amount || 0);
    });
  }

  registerHelper(name: string, helper: Handlebars.HelperDelegate): void {
    this.helpers.set(name, helper);
    this.handlebars.registerHelper(name, helper);
  }

  unregisterHelper(name: string): void {
    this.helpers.delete(name);
    this.handlebars.unregisterHelper(name);
  }

  compileTemplate(templateString: string, templateId?: string): HandlebarsTemplateDelegate {
    try {
      const compiled = this.handlebars.compile(templateString);
      
      if (templateId) {
        this.compiledTemplates.set(templateId, compiled);
      }
      
      return compiled;
    } catch (error) {
      logger.error('Template compilation failed', { error, templateId });
      throw new Error(`Template compilation failed: ${error.message}`);
    }
  }

  renderTemplate(
    templateString: string,
    context: TemplateContext,
    templateId?: string
  ): RenderResult {
    try {
      let compiled: HandlebarsTemplateDelegate;

      if (templateId && this.compiledTemplates.has(templateId)) {
        compiled = this.compiledTemplates.get(templateId)!;
      } else {
        compiled = this.compileTemplate(templateString, templateId);
      }

      // Validate template variables
      const validation = this.validateTemplateContext(templateString, context);
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Missing required template variables',
          missingVariables: validation.missingVariables
        };
      }

      const content = compiled(context);
      
      return {
        success: true,
        content
      };
    } catch (error) {
      logger.error('Template rendering failed', { error, templateId });
      return {
        success: false,
        error: error.message
      };
    }
  }

  renderTemplateFromModel(
    template: Template,
    context: TemplateContext,
    type: NotificationType,
    language: string = 'en'
  ): RenderResult {
    try {
      // Find the appropriate localization
      const localization = template.localizations.find(loc => loc.language === language) ||
                          template.localizations.find(loc => loc.language === template.defaultLanguage);

      if (!localization) {
        return {
          success: false,
          error: `No localization found for language: ${language}`
        };
      }

      // Get content for the specific notification type
      const content = localization.content[type];
      if (!content) {
        return {
          success: false,
          error: `No content found for notification type: ${type}`
        };
      }

      // Validate required variables
      const validation = this.validateTemplateVariables(template.variables, context.data || {});
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Missing required template variables',
          missingVariables: validation.missingVariables
        };
      }

      // Render based on notification type
      let templateString: string;
      switch (type) {
        case NotificationType.EMAIL:
          templateString = content.htmlBody || content.textBody || '';
          break;
        case NotificationType.SMS:
          templateString = content.message || '';
          break;
        case NotificationType.PUSH:
          templateString = `${content.title}: ${content.body}`;
          break;
        case NotificationType.IN_APP:
          templateString = `${content.title}: ${content.message}`;
          break;
        default:
          return {
            success: false,
            error: `Unsupported notification type: ${type}`
          };
      }

      return this.renderTemplate(templateString, context, template.id);
    } catch (error) {
      logger.error('Template model rendering failed', { error, templateId: template.id });
      return {
        success: false,
        error: error.message
      };
    }
  }

  private validateTemplateContext(templateString: string, context: TemplateContext): {
    isValid: boolean;
    missingVariables: string[];
  } {
    const variableRegex = /\{\{([^}]+)\}\}/g;
    const requiredVariables = new Set<string>();
    let match;

    while ((match = variableRegex.exec(templateString)) !== null) {
      const variable = match[1].trim();
      // Skip helpers and built-in variables
      if (!variable.includes(' ') && !variable.startsWith('#') && !variable.startsWith('/')) {
        requiredVariables.add(variable);
      }
    }

    const missingVariables: string[] = [];
    const flatContext = this.flattenContext(context);

    for (const variable of requiredVariables) {
      if (!(variable in flatContext)) {
        missingVariables.push(variable);
      }
    }

    return {
      isValid: missingVariables.length === 0,
      missingVariables
    };
  }

  private validateTemplateVariables(
    templateVariables: TemplateVariable[],
    data: Record<string, any>
  ): {
    isValid: boolean;
    missingVariables: string[];
  } {
    const missingVariables: string[] = [];

    for (const variable of templateVariables) {
      if (variable.required && !(variable.name in data)) {
        missingVariables.push(variable.name);
      }
    }

    return {
      isValid: missingVariables.length === 0,
      missingVariables
    };
  }

  private flattenContext(context: TemplateContext, prefix = ''): Record<string, any> {
    const flattened: Record<string, any> = {};

    for (const [key, value] of Object.entries(context)) {
      const fullKey = prefix ? `${prefix}.${key}` : key;

      if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
        Object.assign(flattened, this.flattenContext(value, fullKey));
      } else {
        flattened[fullKey] = value;
      }
    }

    return flattened;
  }

  precompileTemplates(templates: Template[]): void {
    for (const template of templates) {
      for (const localization of template.localizations) {
        for (const [type, content] of Object.entries(localization.content)) {
          if (content) {
            try {
              let templateString: string;
              switch (type) {
                case NotificationType.EMAIL:
                  if (content.htmlBody) {
                    this.compileTemplate(content.htmlBody, `${template.id}_${localization.language}_email_html`);
                  }
                  if (content.textBody) {
                    this.compileTemplate(content.textBody, `${template.id}_${localization.language}_email_text`);
                  }
                  if (content.subject) {
                    this.compileTemplate(content.subject, `${template.id}_${localization.language}_email_subject`);
                  }
                  break;
                case NotificationType.SMS:
                  if (content.message) {
                    this.compileTemplate(content.message, `${template.id}_${localization.language}_sms`);
                  }
                  break;
                case NotificationType.PUSH:
                  if (content.title) {
                    this.compileTemplate(content.title, `${template.id}_${localization.language}_push_title`);
                  }
                  if (content.body) {
                    this.compileTemplate(content.body, `${template.id}_${localization.language}_push_body`);
                  }
                  break;
                case NotificationType.IN_APP:
                  if (content.title) {
                    this.compileTemplate(content.title, `${template.id}_${localization.language}_inapp_title`);
                  }
                  if (content.message) {
                    this.compileTemplate(content.message, `${template.id}_${localization.language}_inapp_message`);
                  }
                  break;
              }
            } catch (error) {
              logger.error('Failed to precompile template', {
                error,
                templateId: template.id,
                language: localization.language,
                type
              });
            }
          }
        }
      }
    }
  }

  clearCompiledTemplates(): void {
    this.compiledTemplates.clear();
  }

  getCompiledTemplateCount(): number {
    return this.compiledTemplates.size;
  }

  getRegisteredHelpers(): string[] {
    return Array.from(this.helpers.keys());
  }

  // Template testing utilities
  testTemplate(templateString: string, testData: TemplateContext[]): {
    success: boolean;
    results: Array<{
      data: TemplateContext;
      result: RenderResult;
    }>;
  } {
    const results = testData.map(data => ({
      data,
      result: this.renderTemplate(templateString, data)
    }));

    const success = results.every(r => r.result.success);

    return { success, results };
  }

  extractVariables(templateString: string): string[] {
    const variableRegex = /\{\{([^}]+)\}\}/g;
    const variables = new Set<string>();
    let match;

    while ((match = variableRegex.exec(templateString)) !== null) {
      const variable = match[1].trim();
      // Skip helpers and built-in variables
      if (!variable.includes(' ') && !variable.startsWith('#') && !variable.startsWith('/')) {
        variables.add(variable);
      }
    }

    return Array.from(variables);
  }

  validateTemplateSyntax(templateString: string): {
    isValid: boolean;
    errors: string[];
  } {
    try {
      this.handlebars.compile(templateString);
      return { isValid: true, errors: [] };
    } catch (error) {
      return {
        isValid: false,
        errors: [error.message]
      };
    }
  }
}

// Singleton instance
export const templateEngine = new TemplateEngine();