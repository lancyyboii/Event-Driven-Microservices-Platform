import { Request, Response } from 'express';
import { logger } from '@/utils/logger';
import { 
  TemplateService,
  CreateTemplateRequest,
  UpdateTemplateRequest,
  AuthenticatedRequest,
  ApiResponse,
  PaginationOptions
} from '@/types';
import { TemplateModel } from '@/models/template';
import { ValidationHelper } from '@/utils/validation';

export class TemplateController {
  private templateService: TemplateService;
  private templateModel: TemplateModel;

  constructor(
    templateService: TemplateService,
    templateModel: TemplateModel
  ) {
    this.templateService = templateService;
    this.templateModel = templateModel;
  }

  async createTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const request: CreateTemplateRequest = req.body;
      
      logger.info('Creating template', {
        userId: req.user?.id,
        name: request.name,
        type: request.type
      });

      // Validate template content
      const validationResult = await this.templateService.validateTemplate(request);
      if (!validationResult.isValid) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template validation failed',
          message: validationResult.errors?.join(', ') || 'Invalid template content'
        };
        res.status(400).json(response);
        return;
      }

      // Create template
      const template = await this.templateService.createTemplate({
        ...request,
        metadata: {
          ...request.metadata,
          createdBy: req.user?.id,
          updatedBy: req.user?.id
        }
      });

      const response: ApiResponse<any> = {
        success: true,
        data: template,
        message: 'Template created successfully'
      };

      res.status(201).json(response);

    } catch (error) {
      logger.error('Failed to create template', {
        error,
        userId: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to create template'
      };

      res.status(400).json(response);
    }
  }

  async getTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      
      logger.info('Getting template', { id, userId: req.user?.id });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<any> = {
        success: true,
        data: template,
        message: 'Template retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get template', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve template'
      };

      res.status(500).json(response);
    }
  }

  async getTemplateBySlug(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { slug } = req.params;
      
      logger.info('Getting template by slug', { slug, userId: req.user?.id });

      const template = await this.templateService.getTemplateBySlug(slug);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<any> = {
        success: true,
        data: template,
        message: 'Template retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get template by slug', {
        error,
        slug: req.params.slug,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve template'
      };

      res.status(500).json(response);
    }
  }

  async listTemplates(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        page = 1,
        limit = 20,
        type,
        category,
        status,
        tags,
        search
      } = req.query;

      logger.info('Listing templates', {
        userId: req.user?.id,
        filters: { type, category, status, tags, search }
      });

      const pagination: PaginationOptions = {
        page: parseInt(page as string),
        limit: Math.min(parseInt(limit as string), 100), // Max 100 per page
        offset: (parseInt(page as string) - 1) * parseInt(limit as string)
      };

      // Build filters
      const filters: any = {};
      if (type) filters.type = type;
      if (category) filters.category = category;
      if (status) filters.status = status;
      if (tags) filters.tags = (tags as string).split(',');
      if (search) filters.search = search;

      const templates = await this.templateService.listTemplates(filters, pagination);
      const total = await this.templateModel.count(filters);

      const response: ApiResponse<any> = {
        success: true,
        data: {
          templates,
          pagination: {
            page: pagination.page,
            limit: pagination.limit,
            total,
            totalPages: Math.ceil(total / pagination.limit)
          }
        },
        message: 'Templates retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to list templates', {
        error,
        userId: req.user?.id,
        query: req.query
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve templates'
      };

      res.status(500).json(response);
    }
  }

  async updateTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updates: UpdateTemplateRequest = req.body;

      logger.info('Updating template', { id, userId: req.user?.id, updates });

      const existingTemplate = await this.templateService.getTemplate(id);
      
      if (!existingTemplate) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Validate updated template content if provided
      if (updates.content) {
        const validationResult = await this.templateService.validateTemplate({
          ...existingTemplate,
          ...updates
        });
        
        if (!validationResult.isValid) {
          const response: ApiResponse<null> = {
            success: false,
            error: 'Template validation failed',
            message: validationResult.errors?.join(', ') || 'Invalid template content'
          };
          res.status(400).json(response);
          return;
        }
      }

      const updatedTemplate = await this.templateService.updateTemplate(id, {
        ...updates,
        metadata: {
          ...updates.metadata,
          updatedBy: req.user?.id
        }
      });

      const response: ApiResponse<any> = {
        success: true,
        data: updatedTemplate,
        message: 'Template updated successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to update template', {
        error,
        id: req.params.id,
        userId: req.user?.id,
        updates: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to update template'
      };

      res.status(400).json(response);
    }
  }

  async deleteTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Deleting template', { id, userId: req.user?.id });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      await this.templateService.deleteTemplate(id);

      const response: ApiResponse<null> = {
        success: true,
        data: null,
        message: 'Template deleted successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to delete template', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to delete template'
      };

      res.status(500).json(response);
    }
  }

  async publishTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Publishing template', { id, userId: req.user?.id });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Validate template before publishing
      const validationResult = await this.templateService.validateTemplate(template);
      if (!validationResult.isValid) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template validation failed',
          message: validationResult.errors?.join(', ') || 'Template cannot be published due to validation errors'
        };
        res.status(400).json(response);
        return;
      }

      const publishedTemplate = await this.templateService.publishTemplate(id);

      const response: ApiResponse<any> = {
        success: true,
        data: publishedTemplate,
        message: 'Template published successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to publish template', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to publish template'
      };

      res.status(500).json(response);
    }
  }

  async unpublishTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Unpublishing template', { id, userId: req.user?.id });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      const unpublishedTemplate = await this.templateService.unpublishTemplate(id);

      const response: ApiResponse<any> = {
        success: true,
        data: unpublishedTemplate,
        message: 'Template unpublished successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to unpublish template', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to unpublish template'
      };

      res.status(500).json(response);
    }
  }

  async cloneTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, description } = req.body;

      logger.info('Cloning template', { id, userId: req.user?.id, newName: name });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      const clonedTemplate = await this.templateService.cloneTemplate(id, {
        name: name || `${template.name} (Copy)`,
        description: description || template.description,
        createdBy: req.user?.id
      });

      const response: ApiResponse<any> = {
        success: true,
        data: clonedTemplate,
        message: 'Template cloned successfully'
      };

      res.status(201).json(response);

    } catch (error) {
      logger.error('Failed to clone template', {
        error,
        id: req.params.id,
        userId: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to clone template'
      };

      res.status(400).json(response);
    }
  }

  async renderTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { data, language = 'en' } = req.body;

      logger.info('Rendering template', { id, userId: req.user?.id, language });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      const renderedContent = await this.templateService.renderTemplate(
        template,
        data || {},
        language
      );

      const response: ApiResponse<any> = {
        success: true,
        data: renderedContent,
        message: 'Template rendered successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to render template', {
        error,
        id: req.params.id,
        userId: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to render template'
      };

      res.status(400).json(response);
    }
  }

  async previewTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { content, type, data = {} } = req.body;

      logger.info('Previewing template', { userId: req.user?.id, type });

      // Validate template content structure
      if (!content || !type) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required fields',
          message: 'Template content and type are required'
        };
        res.status(400).json(response);
        return;
      }

      // Create a temporary template for preview
      const tempTemplate = {
        id: 'preview',
        name: 'Preview Template',
        type,
        content,
        status: 'draft' as const,
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Validate the template
      const validationResult = await this.templateService.validateTemplate(tempTemplate);
      if (!validationResult.isValid) {
        const response: ApiResponse<any> = {
          success: false,
          error: 'Template validation failed',
          message: 'Template preview failed due to validation errors',
          data: {
            errors: validationResult.errors
          }
        };
        res.status(400).json(response);
        return;
      }

      // Render the template
      const renderedContent = await this.templateService.renderTemplate(
        tempTemplate,
        data,
        'en'
      );

      const response: ApiResponse<any> = {
        success: true,
        data: {
          rendered: renderedContent,
          validation: validationResult
        },
        message: 'Template preview generated successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to preview template', {
        error,
        userId: req.user?.id,
        body: req.body
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to generate template preview'
      };

      res.status(400).json(response);
    }
  }

  async getTemplateStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Getting template stats', { id, userId: req.user?.id });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      const stats = await this.templateModel.getStats(id);

      const response: ApiResponse<any> = {
        success: true,
        data: stats,
        message: 'Template statistics retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get template stats', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve template statistics'
      };

      res.status(500).json(response);
    }
  }

  async getTemplateVariables(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      logger.info('Getting template variables', { id, userId: req.user?.id });

      const template = await this.templateService.getTemplate(id);
      
      if (!template) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Template not found',
          message: 'The requested template does not exist'
        };
        res.status(404).json(response);
        return;
      }

      // Extract variables from template content
      const variables = this.extractTemplateVariables(template.content);

      const response: ApiResponse<any> = {
        success: true,
        data: { variables },
        message: 'Template variables retrieved successfully'
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to get template variables', {
        error,
        id: req.params.id,
        userId: req.user?.id
      });

      const response: ApiResponse<null> = {
        success: false,
        error: error.message,
        message: 'Failed to retrieve template variables'
      };

      res.status(500).json(response);
    }
  }

  private extractTemplateVariables(content: any): string[] {
    const variables = new Set<string>();
    const variableRegex = /\{\{([^}]+)\}\}/g;

    const extractFromString = (str: string) => {
      let match;
      while ((match = variableRegex.exec(str)) !== null) {
        const variable = match[1].trim().split(' ')[0]; // Get the variable name (before any helpers)
        if (!variable.startsWith('#') && !variable.startsWith('/')) { // Exclude block helpers
          variables.add(variable);
        }
      }
    };

    const extractFromObject = (obj: any) => {
      if (typeof obj === 'string') {
        extractFromString(obj);
      } else if (typeof obj === 'object' && obj !== null) {
        Object.values(obj).forEach(value => extractFromObject(value));
      }
    };

    extractFromObject(content);
    return Array.from(variables);
  }
}