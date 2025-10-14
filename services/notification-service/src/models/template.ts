import { v4 as uuidv4 } from 'uuid';
import { NotificationType, NotificationCategory } from './notification';

export enum TemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived'
}

export interface TemplateVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'array' | 'object';
  required: boolean;
  defaultValue?: any;
  description?: string;
  validation?: {
    pattern?: string;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
  };
}

export interface EmailTemplateContent {
  subject: string;
  htmlBody?: string;
  textBody?: string;
  preheader?: string;
}

export interface SmsTemplateContent {
  message: string;
}

export interface PushTemplateContent {
  title: string;
  body: string;
  icon?: string;
  sound?: string;
  badge?: number;
}

export interface InAppTemplateContent {
  title: string;
  message: string;
  actionText?: string;
  actionUrl?: string;
}

export interface TemplateContent {
  email?: EmailTemplateContent;
  sms?: SmsTemplateContent;
  push?: PushTemplateContent;
  inApp?: InAppTemplateContent;
}

export interface TemplateLocalization {
  language: string;
  content: TemplateContent;
}

export interface TemplateMetadata {
  tags?: string[];
  description?: string;
  author?: string;
  version?: string;
  changelog?: Array<{
    version: string;
    date: Date;
    changes: string[];
    author: string;
  }>;
}

export interface TemplateUsageStats {
  totalUsage: number;
  lastUsed?: Date;
  successRate: number;
  averageDeliveryTime?: number;
  usageByType: Record<NotificationType, number>;
  usageByMonth: Record<string, number>;
}

export interface Template {
  id: string;
  name: string;
  slug: string;
  type: NotificationType[];
  category: NotificationCategory;
  status: TemplateStatus;
  
  // Content
  defaultLanguage: string;
  localizations: TemplateLocalization[];
  
  // Variables
  variables: TemplateVariable[];
  
  // Metadata
  metadata?: TemplateMetadata;
  
  // Usage tracking
  usageStats: TemplateUsageStats;
  
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  publishedAt?: Date;
  
  // Validation
  isValid: boolean;
  validationErrors?: string[];
}

export class TemplateModel {
  private templates: Map<string, Template> = new Map();

  create(data: Partial<Template>): Template {
    const slug = this.generateSlug(data.name || 'untitled');
    
    const template: Template = {
      id: data.id || uuidv4(),
      name: data.name || 'Untitled Template',
      slug,
      type: data.type || [NotificationType.EMAIL],
      category: data.category || NotificationCategory.TRANSACTIONAL,
      status: data.status || TemplateStatus.DRAFT,
      defaultLanguage: data.defaultLanguage || 'en',
      localizations: data.localizations || [],
      variables: data.variables || [],
      metadata: data.metadata,
      usageStats: {
        totalUsage: 0,
        successRate: 0,
        usageByType: {} as Record<NotificationType, number>,
        usageByMonth: {},
        ...data.usageStats
      },
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: data.publishedAt,
      isValid: false,
      validationErrors: []
    };

    // Validate template
    this.validateTemplate(template);

    this.templates.set(template.id, template);
    return template;
  }

  findById(id: string): Template | undefined {
    return this.templates.get(id);
  }

  findBySlug(slug: string): Template | undefined {
    return Array.from(this.templates.values()).find(template => template.slug === slug);
  }

  findByName(name: string): Template | undefined {
    return Array.from(this.templates.values()).find(template => template.name === name);
  }

  findByType(type: NotificationType): Template[] {
    return Array.from(this.templates.values()).filter(template =>
      template.type.includes(type)
    );
  }

  findByCategory(category: NotificationCategory): Template[] {
    return Array.from(this.templates.values()).filter(template =>
      template.category === category
    );
  }

  findByStatus(status: TemplateStatus): Template[] {
    return Array.from(this.templates.values()).filter(template =>
      template.status === status
    );
  }

  findActive(): Template[] {
    return this.findByStatus(TemplateStatus.ACTIVE);
  }

  findByTags(tags: string[]): Template[] {
    return Array.from(this.templates.values()).filter(template =>
      template.metadata?.tags?.some(tag => tags.includes(tag))
    );
  }

  update(id: string, updates: Partial<Template>): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    // Generate new slug if name changed
    let slug = template.slug;
    if (updates.name && updates.name !== template.name) {
      slug = this.generateSlug(updates.name);
    }

    const updatedTemplate = {
      ...template,
      ...updates,
      id: template.id, // Prevent ID changes
      slug,
      updatedAt: new Date()
    };

    // Validate updated template
    this.validateTemplate(updatedTemplate);

    this.templates.set(id, updatedTemplate);
    return updatedTemplate;
  }

  addLocalization(id: string, localization: TemplateLocalization): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    // Remove existing localization for the same language
    const localizations = template.localizations.filter(
      loc => loc.language !== localization.language
    );
    localizations.push(localization);

    return this.update(id, { localizations });
  }

  removeLocalization(id: string, language: string): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    const localizations = template.localizations.filter(
      loc => loc.language !== language
    );

    return this.update(id, { localizations });
  }

  getContent(id: string, language?: string): TemplateContent | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    const targetLanguage = language || template.defaultLanguage;
    const localization = template.localizations.find(
      loc => loc.language === targetLanguage
    );

    if (localization) {
      return localization.content;
    }

    // Fallback to default language
    const defaultLocalization = template.localizations.find(
      loc => loc.language === template.defaultLanguage
    );

    return defaultLocalization?.content;
  }

  incrementUsage(id: string, type: NotificationType): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const usageStats = {
      ...template.usageStats,
      totalUsage: template.usageStats.totalUsage + 1,
      lastUsed: now,
      usageByType: {
        ...template.usageStats.usageByType,
        [type]: (template.usageStats.usageByType[type] || 0) + 1
      },
      usageByMonth: {
        ...template.usageStats.usageByMonth,
        [monthKey]: (template.usageStats.usageByMonth[monthKey] || 0) + 1
      }
    };

    return this.update(id, { usageStats });
  }

  updateSuccessRate(id: string, successful: boolean): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    const totalAttempts = template.usageStats.totalUsage;
    const currentSuccessful = Math.round(template.usageStats.successRate * totalAttempts / 100);
    const newSuccessful = successful ? currentSuccessful + 1 : currentSuccessful;
    const newSuccessRate = totalAttempts > 0 ? (newSuccessful / totalAttempts) * 100 : 0;

    const usageStats = {
      ...template.usageStats,
      successRate: newSuccessRate
    };

    return this.update(id, { usageStats });
  }

  publish(id: string): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    if (!template.isValid) {
      throw new Error('Cannot publish invalid template');
    }

    return this.update(id, {
      status: TemplateStatus.ACTIVE,
      publishedAt: new Date()
    });
  }

  unpublish(id: string): Template | undefined {
    return this.update(id, {
      status: TemplateStatus.INACTIVE
    });
  }

  archive(id: string): Template | undefined {
    return this.update(id, {
      status: TemplateStatus.ARCHIVED
    });
  }

  delete(id: string): boolean {
    return this.templates.delete(id);
  }

  clone(id: string, newName?: string): Template | undefined {
    const template = this.templates.get(id);
    if (!template) {
      return undefined;
    }

    const clonedTemplate = {
      ...template,
      id: uuidv4(),
      name: newName || `${template.name} (Copy)`,
      status: TemplateStatus.DRAFT,
      usageStats: {
        totalUsage: 0,
        successRate: 0,
        usageByType: {} as Record<NotificationType, number>,
        usageByMonth: {}
      },
      publishedAt: undefined
    };

    return this.create(clonedTemplate);
  }

  private generateSlug(name: string): string {
    let baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();

    let slug = baseSlug;
    let counter = 1;

    while (this.findBySlug(slug)) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    return slug;
  }

  private validateTemplate(template: Template): void {
    const errors: string[] = [];

    // Validate name
    if (!template.name || template.name.trim().length === 0) {
      errors.push('Template name is required');
    }

    // Validate type
    if (!template.type || template.type.length === 0) {
      errors.push('At least one notification type is required');
    }

    // Validate localizations
    if (template.localizations.length === 0) {
      errors.push('At least one localization is required');
    }

    // Validate default language exists
    const hasDefaultLanguage = template.localizations.some(
      loc => loc.language === template.defaultLanguage
    );
    if (!hasDefaultLanguage) {
      errors.push(`Default language '${template.defaultLanguage}' localization is missing`);
    }

    // Validate content for each type
    for (const localization of template.localizations) {
      for (const type of template.type) {
        const content = localization.content[type];
        if (!content) {
          errors.push(`Missing ${type} content for language '${localization.language}'`);
          continue;
        }

        switch (type) {
          case NotificationType.EMAIL:
            if (!content.subject) {
              errors.push(`Email subject is required for language '${localization.language}'`);
            }
            if (!content.htmlBody && !content.textBody) {
              errors.push(`Email body (HTML or text) is required for language '${localization.language}'`);
            }
            break;
          case NotificationType.SMS:
            if (!content.message) {
              errors.push(`SMS message is required for language '${localization.language}'`);
            }
            break;
          case NotificationType.PUSH:
            if (!content.title || !content.body) {
              errors.push(`Push title and body are required for language '${localization.language}'`);
            }
            break;
          case NotificationType.IN_APP:
            if (!content.title || !content.message) {
              errors.push(`In-app title and message are required for language '${localization.language}'`);
            }
            break;
        }
      }
    }

    // Validate variables
    for (const variable of template.variables) {
      if (!variable.name) {
        errors.push('Variable name is required');
      }
      if (!variable.type) {
        errors.push(`Variable type is required for '${variable.name}'`);
      }
    }

    template.isValid = errors.length === 0;
    template.validationErrors = errors;
  }

  getStats(): {
    total: number;
    byStatus: Record<TemplateStatus, number>;
    byType: Record<NotificationType, number>;
    byCategory: Record<NotificationCategory, number>;
    totalUsage: number;
    averageSuccessRate: number;
  } {
    const templates = Array.from(this.templates.values());
    
    const byStatus = {} as Record<TemplateStatus, number>;
    const byType = {} as Record<NotificationType, number>;
    const byCategory = {} as Record<NotificationCategory, number>;

    // Initialize counters
    Object.values(TemplateStatus).forEach(status => byStatus[status] = 0);
    Object.values(NotificationType).forEach(type => byType[type] = 0);
    Object.values(NotificationCategory).forEach(category => byCategory[category] = 0);

    let totalUsage = 0;
    let totalSuccessRate = 0;

    // Count templates and usage
    templates.forEach(template => {
      byStatus[template.status]++;
      byCategory[template.category]++;
      template.type.forEach(type => byType[type]++);
      totalUsage += template.usageStats.totalUsage;
      totalSuccessRate += template.usageStats.successRate;
    });

    return {
      total: templates.length,
      byStatus,
      byType,
      byCategory,
      totalUsage,
      averageSuccessRate: templates.length > 0 ? totalSuccessRate / templates.length : 0
    };
  }

  clear(): void {
    this.templates.clear();
  }

  getAll(): Template[] {
    return Array.from(this.templates.values());
  }
}

export const templateModel = new TemplateModel();