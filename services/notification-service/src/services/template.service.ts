import { logger } from '@/utils/logger';
import { templateEngine } from '@/utils/template-engine';
import { TemplateService, Template, TemplateContent, CreateTemplateRequest, UpdateTemplateRequest } from '@/types';
import { TemplateModel } from '@/models/template';
import { v4 as uuidv4 } from 'uuid';

export class TemplateServiceImpl implements TemplateService {
  private templateModel: TemplateModel;

  constructor(templateModel: TemplateModel) {
    this.templateModel = templateModel;
  }

  async createTemplate(request: CreateTemplateRequest): Promise<Template> {
    try {
      logger.info('Creating template', { name: request.name, type: request.type });

      // Validate template content
      await this.validateTemplateContent(request.content);

      const template: Template = {
        id: uuidv4(),
        name: request.name,
        slug: this.generateSlug(request.name),
        description: request.description,
        type: request.type,
        category: request.category,
        content: request.content,
        variables: request.variables || [],
        localizations: request.localizations || {},
        tags: request.tags || [],
        status: 'draft',
        metadata: {
          createdBy: request.metadata?.createdBy || 'system',
          updatedBy: request.metadata?.createdBy || 'system',
          version: '1.0.0',
          ...request.metadata
        },
        usageStats: {
          totalUsage: 0,
          successfulRenders: 0,
          failedRenders: 0,
          lastUsed: undefined,
          averageRenderTime: 0
        },
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const createdTemplate = await this.templateModel.create(template);
      
      logger.info('Template created successfully', { 
        id: createdTemplate.id, 
        name: createdTemplate.name 
      });

      return createdTemplate;

    } catch (error) {
      logger.error('Failed to create template', { error, request });
      throw error;
    }
  }

  async updateTemplate(id: string, request: UpdateTemplateRequest): Promise<Template> {
    try {
      logger.info('Updating template', { id, updates: Object.keys(request) });

      const existingTemplate = await this.templateModel.findById(id);
      if (!existingTemplate) {
        throw new Error(`Template not found: ${id}`);
      }

      // Validate template content if provided
      if (request.content) {
        await this.validateTemplateContent(request.content);
      }

      const updates: Partial<Template> = {
        ...request,
        updatedAt: new Date()
      };

      // Update version if content changed
      if (request.content) {
        const currentVersion = existingTemplate.metadata.version;
        const versionParts = currentVersion.split('.').map(Number);
        versionParts[2]++; // Increment patch version
        updates.metadata = {
          ...existingTemplate.metadata,
          ...request.metadata,
          version: versionParts.join('.')
        };
      }

      const updatedTemplate = await this.templateModel.update(id, updates);
      
      logger.info('Template updated successfully', { id, version: updatedTemplate.metadata.version });

      return updatedTemplate;

    } catch (error) {
      logger.error('Failed to update template', { error, id, request });
      throw error;
    }
  }

  async getTemplate(id: string): Promise<Template | null> {
    try {
      return await this.templateModel.findById(id);
    } catch (error) {
      logger.error('Failed to get template', { error, id });
      throw error;
    }
  }

  async getTemplateBySlug(slug: string): Promise<Template | null> {
    try {
      return await this.templateModel.findBySlug(slug);
    } catch (error) {
      logger.error('Failed to get template by slug', { error, slug });
      throw error;
    }
  }

  async listTemplates(options: {
    type?: string;
    category?: string;
    status?: string;
    tags?: string[];
    search?: string;
    limit?: number;
    offset?: number;
  } = {}): Promise<{ templates: Template[]; total: number }> {
    try {
      const templates = await this.templateModel.findMany({
        type: options.type,
        category: options.category,
        status: options.status,
        tags: options.tags,
        limit: options.limit || 50,
        offset: options.offset || 0
      });

      // Apply search filter if provided
      let filteredTemplates = templates;
      if (options.search) {
        const searchLower = options.search.toLowerCase();
        filteredTemplates = templates.filter(template =>
          template.name.toLowerCase().includes(searchLower) ||
          template.description?.toLowerCase().includes(searchLower) ||
          template.tags.some(tag => tag.toLowerCase().includes(searchLower))
        );
      }

      return {
        templates: filteredTemplates,
        total: filteredTemplates.length
      };

    } catch (error) {
      logger.error('Failed to list templates', { error, options });
      throw error;
    }
  }

  async renderTemplate(
    templateId: string,
    context: Record<string, any>,
    locale?: string
  ): Promise<{
    success: boolean;
    content?: TemplateContent;
    error?: string;
    renderTime?: number;
  }> {
    const startTime = Date.now();

    try {
      logger.info('Rendering template', { templateId, locale });

      const template = await this.templateModel.findById(templateId);
      if (!template) {
        throw new Error(`Template not found: ${templateId}`);
      }

      if (template.status !== 'published') {
        throw new Error(`Template not published: ${templateId}`);
      }

      // Get localized content if available
      const content = locale && template.localizations[locale] 
        ? template.localizations[locale] 
        : template.content;

      const renderedContent: TemplateContent = {};

      // Render email content
      if (content.email) {
        if (content.email.subject) {
          const subjectResult = templateEngine.renderTemplate(content.email.subject, context);
          if (!subjectResult.success) {
            throw new Error(`Failed to render email subject: ${subjectResult.error}`);
          }
          renderedContent.email = { ...renderedContent.email, subject: subjectResult.content };
        }

        if (content.email.htmlBody) {
          const htmlResult = templateEngine.renderTemplate(content.email.htmlBody, context);
          if (!htmlResult.success) {
            throw new Error(`Failed to render email HTML: ${htmlResult.error}`);
          }
          renderedContent.email = { ...renderedContent.email, htmlBody: htmlResult.content };
        }

        if (content.email.textBody) {
          const textResult = templateEngine.renderTemplate(content.email.textBody, context);
          if (!textResult.success) {
            throw new Error(`Failed to render email text: ${textResult.error}`);
          }
          renderedContent.email = { ...renderedContent.email, textBody: textResult.content };
        }
      }

      // Render SMS content
      if (content.sms?.message) {
        const smsResult = templateEngine.renderTemplate(content.sms.message, context);
        if (!smsResult.success) {
          throw new Error(`Failed to render SMS: ${smsResult.error}`);
        }
        renderedContent.sms = { message: smsResult.content };
      }

      // Render push content
      if (content.push) {
        if (content.push.title) {
          const titleResult = templateEngine.renderTemplate(content.push.title, context);
          if (!titleResult.success) {
            throw new Error(`Failed to render push title: ${titleResult.error}`);
          }
          renderedContent.push = { ...renderedContent.push, title: titleResult.content };
        }

        if (content.push.body) {
          const bodyResult = templateEngine.renderTemplate(content.push.body, context);
          if (!bodyResult.success) {
            throw new Error(`Failed to render push body: ${bodyResult.error}`);
          }
          renderedContent.push = { ...renderedContent.push, body: bodyResult.content };
        }
      }

      // Render in-app content
      if (content.inApp) {
        if (content.inApp.title) {
          const titleResult = templateEngine.renderTemplate(content.inApp.title, context);
          if (!titleResult.success) {
            throw new Error(`Failed to render in-app title: ${titleResult.error}`);
          }
          renderedContent.inApp = { ...renderedContent.inApp, title: titleResult.content };
        }

        if (content.inApp.message) {
          const messageResult = templateEngine.renderTemplate(content.inApp.message, context);
          if (!messageResult.success) {
            throw new Error(`Failed to render in-app message: ${messageResult.error}`);
          }
          renderedContent.inApp = { ...renderedContent.inApp, message: messageResult.content };
        }
      }

      const renderTime = Date.now() - startTime;

      // Update usage statistics
      await this.templateModel.incrementUsage(templateId);
      await this.templateModel.updateSuccessRate(templateId, true, renderTime);

      logger.info('Template rendered successfully', { 
        templateId, 
        renderTime,
        locale 
      });

      return {
        success: true,
        content: renderedContent,
        renderTime
      };

    } catch (error) {
      const renderTime = Date.now() - startTime;
      
      // Update failure statistics
      await this.templateModel.updateSuccessRate(templateId, false, renderTime);

      logger.error('Failed to render template', { 
        error, 
        templateId, 
        renderTime,
        locale 
      });

      return {
        success: false,
        error: error.message,
        renderTime
      };
    }
  }

  async validateTemplate(templateId: string, testContext?: Record<string, any>): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    try {
      const template = await this.templateModel.findById(templateId);
      if (!template) {
        return {
          valid: false,
          errors: [`Template not found: ${templateId}`],
          warnings: []
        };
      }

      const errors: string[] = [];
      const warnings: string[] = [];

      // Validate template content structure
      const contentValidation = await this.validateTemplateContent(template.content);
      if (!contentValidation.valid) {
        errors.push(...contentValidation.errors);
      }
      warnings.push(...contentValidation.warnings);

      // Test rendering with provided context or default context
      const testCtx = testContext || this.generateTestContext(template.variables);
      const renderResult = await this.renderTemplate(templateId, testCtx);
      
      if (!renderResult.success) {
        errors.push(`Render test failed: ${renderResult.error}`);
      }

      // Validate variables
      const missingVars = template.variables
        .filter(v => v.required && !(v.name in testCtx))
        .map(v => v.name);
      
      if (missingVars.length > 0) {
        warnings.push(`Missing required variables in test context: ${missingVars.join(', ')}`);
      }

      return {
        valid: errors.length === 0,
        errors,
        warnings
      };

    } catch (error) {
      logger.error('Template validation failed', { error, templateId });
      return {
        valid: false,
        errors: [error.message],
        warnings: []
      };
    }
  }

  async publishTemplate(id: string): Promise<Template> {
    try {
      logger.info('Publishing template', { id });

      // Validate template before publishing
      const validation = await this.validateTemplate(id);
      if (!validation.valid) {
        throw new Error(`Cannot publish invalid template: ${validation.errors.join(', ')}`);
      }

      const template = await this.templateModel.publish(id);
      
      logger.info('Template published successfully', { id });
      return template;

    } catch (error) {
      logger.error('Failed to publish template', { error, id });
      throw error;
    }
  }

  async unpublishTemplate(id: string): Promise<Template> {
    try {
      logger.info('Unpublishing template', { id });
      
      const template = await this.templateModel.unpublish(id);
      
      logger.info('Template unpublished successfully', { id });
      return template;

    } catch (error) {
      logger.error('Failed to unpublish template', { error, id });
      throw error;
    }
  }

  async deleteTemplate(id: string): Promise<boolean> {
    try {
      logger.info('Deleting template', { id });

      const template = await this.templateModel.findById(id);
      if (!template) {
        throw new Error(`Template not found: ${id}`);
      }

      // Check if template is in use
      if (template.usageStats.totalUsage > 0) {
        logger.warn('Attempting to delete template with usage history', { 
          id, 
          totalUsage: template.usageStats.totalUsage 
        });
      }

      await this.templateModel.delete(id);
      
      logger.info('Template deleted successfully', { id });
      return true;

    } catch (error) {
      logger.error('Failed to delete template', { error, id });
      throw error;
    }
  }

  async cloneTemplate(id: string, newName: string): Promise<Template> {
    try {
      logger.info('Cloning template', { id, newName });

      const originalTemplate = await this.templateModel.findById(id);
      if (!originalTemplate) {
        throw new Error(`Template not found: ${id}`);
      }

      const clonedTemplate = await this.templateModel.clone(id, {
        name: newName,
        slug: this.generateSlug(newName),
        status: 'draft'
      });

      logger.info('Template cloned successfully', { 
        originalId: id, 
        clonedId: clonedTemplate.id,
        newName 
      });

      return clonedTemplate;

    } catch (error) {
      logger.error('Failed to clone template', { error, id, newName });
      throw error;
    }
  }

  async getTemplateStats(id: string): Promise<{
    totalUsage: number;
    successfulRenders: number;
    failedRenders: number;
    successRate: number;
    averageRenderTime: number;
    lastUsed?: Date;
  }> {
    try {
      const template = await this.templateModel.findById(id);
      if (!template) {
        throw new Error(`Template not found: ${id}`);
      }

      const stats = template.usageStats;
      const successRate = stats.totalUsage > 0 
        ? (stats.successfulRenders / stats.totalUsage) * 100 
        : 0;

      return {
        totalUsage: stats.totalUsage,
        successfulRenders: stats.successfulRenders,
        failedRenders: stats.failedRenders,
        successRate,
        averageRenderTime: stats.averageRenderTime,
        lastUsed: stats.lastUsed
      };

    } catch (error) {
      logger.error('Failed to get template stats', { error, id });
      throw error;
    }
  }

  private async validateTemplateContent(content: TemplateContent): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check if at least one content type is provided
    if (!content.email && !content.sms && !content.push && !content.inApp) {
      errors.push('Template must have at least one content type (email, sms, push, or inApp)');
    }

    // Validate email content
    if (content.email) {
      if (!content.email.subject && !content.email.htmlBody && !content.email.textBody) {
        errors.push('Email template must have at least subject, HTML body, or text body');
      }
      
      if (content.email.htmlBody && !content.email.textBody) {
        warnings.push('Email template has HTML body but no text body fallback');
      }
    }

    // Validate SMS content
    if (content.sms) {
      if (!content.sms.message) {
        errors.push('SMS template must have a message');
      } else if (content.sms.message.length > 1600) {
        warnings.push('SMS message is longer than 1600 characters and may be split into multiple messages');
      }
    }

    // Validate push content
    if (content.push) {
      if (!content.push.title || !content.push.body) {
        errors.push('Push template must have both title and body');
      }
      
      if (content.push.title && content.push.title.length > 50) {
        warnings.push('Push notification title is longer than 50 characters and may be truncated');
      }
      
      if (content.push.body && content.push.body.length > 200) {
        warnings.push('Push notification body is longer than 200 characters and may be truncated');
      }
    }

    // Validate in-app content
    if (content.inApp) {
      if (!content.inApp.title || !content.inApp.message) {
        errors.push('In-app template must have both title and message');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private generateTestContext(variables: any[]): Record<string, any> {
    const context: Record<string, any> = {};
    
    for (const variable of variables) {
      switch (variable.type) {
        case 'string':
          context[variable.name] = variable.defaultValue || 'Test String';
          break;
        case 'number':
          context[variable.name] = variable.defaultValue || 123;
          break;
        case 'boolean':
          context[variable.name] = variable.defaultValue || true;
          break;
        case 'date':
          context[variable.name] = variable.defaultValue || new Date().toISOString();
          break;
        case 'object':
          context[variable.name] = variable.defaultValue || { test: 'value' };
          break;
        default:
          context[variable.name] = variable.defaultValue || 'Test Value';
      }
    }

    return context;
  }
}