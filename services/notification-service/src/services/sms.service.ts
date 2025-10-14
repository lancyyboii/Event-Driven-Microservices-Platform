import twilio from 'twilio';
import { logger } from '@/utils/logger';
import { SmsService, SmsRequest, SmsResponse } from '@/types';
import { config } from '@/config';

export class SmsServiceImpl implements SmsService {
  private twilioClient?: twilio.Twilio;
  private isConfigured: boolean = false;

  constructor() {
    this.initialize();
  }

  private initialize(): void {
    try {
      if (config.sms.twilio.accountSid && config.sms.twilio.authToken) {
        this.twilioClient = twilio(
          config.sms.twilio.accountSid,
          config.sms.twilio.authToken
        );
        this.isConfigured = true;
        logger.info('Twilio SMS service initialized');
      } else {
        logger.warn('Twilio SMS service not configured - missing credentials');
      }
    } catch (error) {
      logger.error('Failed to initialize SMS service', { error });
      throw error;
    }
  }

  async sendSms(request: SmsRequest): Promise<SmsResponse> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        throw new Error('SMS service not configured');
      }

      logger.info('Sending SMS', {
        to: request.to,
        from: request.from || config.sms.twilio.from,
        metadata: request.metadata
      });

      const messageOptions: any = {
        body: request.message,
        from: request.from || config.sms.twilio.from,
        to: request.to
      };

      // Add media URLs if provided
      if (request.mediaUrls && request.mediaUrls.length > 0) {
        messageOptions.mediaUrl = request.mediaUrls;
      }

      // Add status callback if configured
      if (config.sms.twilio.statusCallback) {
        messageOptions.statusCallback = config.sms.twilio.statusCallback;
      }

      const message = await this.twilioClient.messages.create(messageOptions);

      logger.info('SMS sent successfully', {
        to: request.to,
        messageId: message.sid,
        status: message.status
      });

      return {
        success: true,
        messageId: message.sid,
        provider: 'twilio',
        status: message.status,
        response: {
          sid: message.sid,
          status: message.status,
          direction: message.direction,
          dateCreated: message.dateCreated,
          price: message.price,
          priceUnit: message.priceUnit
        }
      };

    } catch (error) {
      logger.error('SMS sending failed', {
        error,
        to: request.to,
        message: request.message
      });

      return {
        success: false,
        error: error.message,
        provider: 'twilio',
        errorCode: error.code,
        errorDetails: error.moreInfo
      };
    }
  }

  async sendBulkSms(requests: SmsRequest[]): Promise<SmsResponse[]> {
    const results: SmsResponse[] = [];

    // Process requests in batches to avoid rate limiting
    const batchSize = 10;
    for (let i = 0; i < requests.length; i += batchSize) {
      const batch = requests.slice(i, i + batchSize);
      const batchPromises = batch.map(request => this.sendSms(request));
      const batchResults = await Promise.allSettled(batchPromises);

      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            success: false,
            error: result.reason.message,
            provider: 'twilio'
          });
        }
      }

      // Add delay between batches to respect rate limits
      if (i + batchSize < requests.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return results;
  }

  async getMessageStatus(messageId: string): Promise<{
    status: string;
    errorCode?: string;
    errorMessage?: string;
    dateUpdated?: Date;
    price?: string;
    priceUnit?: string;
  }> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        throw new Error('SMS service not configured');
      }

      const message = await this.twilioClient.messages(messageId).fetch();

      return {
        status: message.status,
        errorCode: message.errorCode?.toString(),
        errorMessage: message.errorMessage,
        dateUpdated: message.dateUpdated,
        price: message.price,
        priceUnit: message.priceUnit
      };

    } catch (error) {
      logger.error('Failed to get message status', { error, messageId });
      throw error;
    }
  }

  async validatePhoneNumber(phoneNumber: string): Promise<{
    valid: boolean;
    formatted?: string;
    countryCode?: string;
    phoneType?: string;
    carrier?: string;
  }> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        throw new Error('SMS service not configured');
      }

      const lookup = await this.twilioClient.lookups.v1
        .phoneNumbers(phoneNumber)
        .fetch({ type: ['carrier'] });

      return {
        valid: true,
        formatted: lookup.phoneNumber,
        countryCode: lookup.countryCode,
        phoneType: lookup.carrier?.type,
        carrier: lookup.carrier?.name
      };

    } catch (error) {
      logger.warn('Phone number validation failed', { error, phoneNumber });
      return {
        valid: false
      };
    }
  }

  async getAccountBalance(): Promise<{
    balance: string;
    currency: string;
  }> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        throw new Error('SMS service not configured');
      }

      const account = await this.twilioClient.api.accounts(config.sms.twilio.accountSid).fetch();

      return {
        balance: account.balance,
        currency: 'USD' // Twilio typically uses USD
      };

    } catch (error) {
      logger.error('Failed to get account balance', { error });
      throw error;
    }
  }

  async getUsageStats(startDate?: Date, endDate?: Date): Promise<{
    messagesSent: number;
    totalCost: string;
    currency: string;
    period: { start: Date; end: Date };
  }> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        throw new Error('SMS service not configured');
      }

      const end = endDate || new Date();
      const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago

      const usage = await this.twilioClient.usage.records.list({
        category: 'sms',
        startDate: start,
        endDate: end
      });

      const totalUsage = usage.reduce((acc, record) => ({
        count: acc.count + parseInt(record.count),
        price: acc.price + parseFloat(record.price)
      }), { count: 0, price: 0 });

      return {
        messagesSent: totalUsage.count,
        totalCost: totalUsage.price.toFixed(2),
        currency: 'USD',
        period: { start, end }
      };

    } catch (error) {
      logger.error('Failed to get usage stats', { error });
      throw error;
    }
  }

  async verifyConfiguration(): Promise<boolean> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        return false;
      }

      // Try to fetch account info to verify credentials
      await this.twilioClient.api.accounts(config.sms.twilio.accountSid).fetch();
      return true;

    } catch (error) {
      logger.error('SMS configuration verification failed', { error });
      return false;
    }
  }

  async getProviderStatus(): Promise<{
    available: boolean;
    configured: boolean;
    verified: boolean;
    provider: string;
    balance?: string;
  }> {
    const verified = await this.verifyConfiguration();
    let balance: string | undefined;

    if (verified) {
      try {
        const balanceInfo = await this.getAccountBalance();
        balance = balanceInfo.balance;
      } catch (error) {
        logger.warn('Failed to get balance for status check', { error });
      }
    }

    return {
      available: this.isConfigured,
      configured: this.isConfigured,
      verified,
      provider: 'twilio',
      balance
    };
  }

  async getDeliveryReport(messageId: string): Promise<{
    messageId: string;
    status: string;
    deliveredAt?: Date;
    errorCode?: string;
    errorMessage?: string;
    segments: number;
    price?: string;
    priceUnit?: string;
  }> {
    try {
      if (!this.isConfigured || !this.twilioClient) {
        throw new Error('SMS service not configured');
      }

      const message = await this.twilioClient.messages(messageId).fetch();

      return {
        messageId: message.sid,
        status: message.status,
        deliveredAt: message.dateUpdated,
        errorCode: message.errorCode?.toString(),
        errorMessage: message.errorMessage,
        segments: message.numSegments,
        price: message.price,
        priceUnit: message.priceUnit
      };

    } catch (error) {
      logger.error('Failed to get delivery report', { error, messageId });
      throw error;
    }
  }

  async getStats(): Promise<{
    totalSent: number;
    successRate: number;
    lastSent?: Date;
    provider: string;
    balance?: string;
  }> {
    try {
      const status = await this.getProviderStatus();
      const usage = await this.getUsageStats();

      return {
        totalSent: usage.messagesSent,
        successRate: 0.95, // This would be calculated from actual delivery reports
        provider: 'twilio',
        balance: status.balance
      };

    } catch (error) {
      logger.error('Failed to get SMS stats', { error });
      return {
        totalSent: 0,
        successRate: 0,
        provider: 'twilio'
      };
    }
  }

  async handleWebhook(payload: any): Promise<void> {
    try {
      logger.info('Processing SMS webhook', { payload });

      const {
        MessageSid: messageId,
        MessageStatus: status,
        ErrorCode: errorCode,
        ErrorMessage: errorMessage,
        To: to,
        From: from
      } = payload;

      // Here you would typically update your notification records
      // with the delivery status information
      logger.info('SMS status update received', {
        messageId,
        status,
        errorCode,
        errorMessage,
        to,
        from
      });

      // Emit event for other services to consume
      // This would integrate with your event system
      
    } catch (error) {
      logger.error('Failed to process SMS webhook', { error, payload });
      throw error;
    }
  }
}