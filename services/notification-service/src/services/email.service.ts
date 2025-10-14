import nodemailer from 'nodemailer';
import sgMail from '@sendgrid/mail';
import { logger } from '@/utils/logger';
import { EmailService, EmailRequest, EmailResponse } from '@/types';
import { config } from '@/config';

export class EmailServiceImpl implements EmailService {
  private smtpTransporter?: nodemailer.Transporter;
  private sendGridConfigured: boolean = false;
  private currentProvider: 'smtp' | 'sendgrid' = 'smtp';

  constructor() {
    this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      // Initialize SMTP if configured
      if (config.email.smtp.host && config.email.smtp.port) {
        this.smtpTransporter = nodemailer.createTransporter({
          host: config.email.smtp.host,
          port: config.email.smtp.port,
          secure: config.email.smtp.secure,
          auth: config.email.smtp.user && config.email.smtp.password ? {
            user: config.email.smtp.user,
            pass: config.email.smtp.password
          } : undefined,
          tls: {
            rejectUnauthorized: config.email.smtp.rejectUnauthorized
          },
          pool: true,
          maxConnections: config.email.smtp.maxConnections,
          maxMessages: config.email.smtp.maxMessages,
          rateDelta: config.email.smtp.rateDelta,
          rateLimit: config.email.smtp.rateLimit
        });

        // Verify SMTP connection
        await this.smtpTransporter.verify();
        logger.info('SMTP transporter initialized and verified');
        this.currentProvider = 'smtp';
      }

      // Initialize SendGrid if configured
      if (config.email.sendgrid.apiKey) {
        sgMail.setApiKey(config.email.sendgrid.apiKey);
        this.sendGridConfigured = true;
        logger.info('SendGrid initialized');
        
        // Use SendGrid as primary if SMTP is not configured
        if (!this.smtpTransporter) {
          this.currentProvider = 'sendgrid';
        }
      }

      if (!this.smtpTransporter && !this.sendGridConfigured) {
        throw new Error('No email provider configured');
      }

    } catch (error) {
      logger.error('Failed to initialize email service', { error });
      throw error;
    }
  }

  async sendEmail(request: EmailRequest): Promise<EmailResponse> {
    try {
      logger.info('Sending email', {
        to: request.to,
        subject: request.subject,
        provider: this.currentProvider,
        metadata: request.metadata
      });

      let result: EmailResponse;

      if (this.currentProvider === 'smtp' && this.smtpTransporter) {
        result = await this.sendViaSmtp(request);
      } else if (this.currentProvider === 'sendgrid' && this.sendGridConfigured) {
        result = await this.sendViaSendGrid(request);
      } else {
        throw new Error('No email provider available');
      }

      if (result.success) {
        logger.info('Email sent successfully', {
          to: request.to,
          messageId: result.messageId,
          provider: result.provider
        });
      } else {
        logger.error('Email sending failed', {
          to: request.to,
          error: result.error,
          provider: result.provider
        });
      }

      return result;

    } catch (error) {
      logger.error('Email service error', {
        error,
        to: request.to,
        subject: request.subject
      });

      return {
        success: false,
        error: error.message,
        provider: this.currentProvider
      };
    }
  }

  private async sendViaSmtp(request: EmailRequest): Promise<EmailResponse> {
    try {
      if (!this.smtpTransporter) {
        throw new Error('SMTP transporter not initialized');
      }

      const mailOptions: nodemailer.SendMailOptions = {
        from: request.from || config.email.smtp.from,
        to: request.to,
        subject: request.subject,
        text: request.textBody,
        html: request.htmlBody,
        replyTo: request.replyTo,
        cc: request.cc,
        bcc: request.bcc,
        attachments: request.attachments?.map(att => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
          encoding: att.encoding,
          cid: att.cid
        })),
        headers: {
          'X-Notification-ID': request.metadata?.notificationId,
          'X-User-ID': request.metadata?.userId,
          'X-Job-ID': request.metadata?.jobId
        }
      };

      const info = await this.smtpTransporter.sendMail(mailOptions);

      return {
        success: true,
        messageId: info.messageId,
        provider: 'smtp',
        response: info.response
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        provider: 'smtp'
      };
    }
  }

  private async sendViaSendGrid(request: EmailRequest): Promise<EmailResponse> {
    try {
      if (!this.sendGridConfigured) {
        throw new Error('SendGrid not configured');
      }

      const msg: sgMail.MailDataRequired = {
        to: request.to,
        from: request.from || config.email.sendgrid.from,
        subject: request.subject,
        text: request.textBody,
        html: request.htmlBody,
        replyTo: request.replyTo,
        cc: request.cc,
        bcc: request.bcc,
        attachments: request.attachments?.map(att => ({
          filename: att.filename,
          content: att.content,
          type: att.contentType,
          disposition: 'attachment',
          contentId: att.cid
        })),
        customArgs: {
          notificationId: request.metadata?.notificationId,
          userId: request.metadata?.userId,
          jobId: request.metadata?.jobId
        }
      };

      const [response] = await sgMail.send(msg);

      return {
        success: true,
        messageId: response.headers['x-message-id'] as string,
        provider: 'sendgrid',
        response: response.statusCode.toString()
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        provider: 'sendgrid'
      };
    }
  }

  async sendBulkEmail(requests: EmailRequest[]): Promise<EmailResponse[]> {
    const results: EmailResponse[] = [];

    for (const request of requests) {
      const result = await this.sendEmail(request);
      results.push(result);
    }

    return results;
  }

  async verifyConfiguration(): Promise<boolean> {
    try {
      if (this.currentProvider === 'smtp' && this.smtpTransporter) {
        await this.smtpTransporter.verify();
        return true;
      } else if (this.currentProvider === 'sendgrid' && this.sendGridConfigured) {
        // SendGrid doesn't have a direct verify method, so we'll assume it's configured correctly
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Email configuration verification failed', { error });
      return false;
    }
  }

  async getProviderStatus(): Promise<{
    smtp: { available: boolean; verified: boolean };
    sendgrid: { available: boolean; configured: boolean };
    current: string;
  }> {
    const smtpVerified = this.smtpTransporter ? await this.verifyConfiguration() : false;

    return {
      smtp: {
        available: !!this.smtpTransporter,
        verified: smtpVerified
      },
      sendgrid: {
        available: this.sendGridConfigured,
        configured: this.sendGridConfigured
      },
      current: this.currentProvider
    };
  }

  async switchProvider(provider: 'smtp' | 'sendgrid'): Promise<boolean> {
    try {
      if (provider === 'smtp' && this.smtpTransporter) {
        this.currentProvider = 'smtp';
        return true;
      } else if (provider === 'sendgrid' && this.sendGridConfigured) {
        this.currentProvider = 'sendgrid';
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Failed to switch email provider', { error, provider });
      return false;
    }
  }

  async getStats(): Promise<{
    totalSent: number;
    successRate: number;
    lastSent?: Date;
    provider: string;
  }> {
    // This would typically be implemented with a metrics store
    // For now, return placeholder data
    return {
      totalSent: 0,
      successRate: 0,
      provider: this.currentProvider
    };
  }

  async close(): Promise<void> {
    try {
      if (this.smtpTransporter) {
        this.smtpTransporter.close();
        logger.info('SMTP transporter closed');
      }
    } catch (error) {
      logger.error('Error closing email service', { error });
    }
  }
}