import admin from 'firebase-admin';
import apn from 'apn';
import { logger } from '@/utils/logger';
import { PushService, PushRequest, PushResponse } from '@/types';
import { config } from '@/config';

export class PushServiceImpl implements PushService {
  private fcmApp?: admin.app.App;
  private apnProvider?: apn.Provider;
  private fcmConfigured: boolean = false;
  private apnConfigured: boolean = false;

  constructor() {
    this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      // Initialize Firebase Admin SDK
      if (config.push.fcm.serviceAccountKey) {
        try {
          const serviceAccount = JSON.parse(config.push.fcm.serviceAccountKey);
          this.fcmApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            projectId: config.push.fcm.projectId
          }, 'notification-service');
          
          this.fcmConfigured = true;
          logger.info('FCM push service initialized');
        } catch (error) {
          logger.error('Failed to initialize FCM', { error });
        }
      }

      // Initialize APNS
      if (config.push.apns.keyId && config.push.apns.teamId && config.push.apns.key) {
        try {
          this.apnProvider = new apn.Provider({
            token: {
              key: config.push.apns.key,
              keyId: config.push.apns.keyId,
              teamId: config.push.apns.teamId
            },
            production: config.push.apns.production
          });
          
          this.apnConfigured = true;
          logger.info('APNS push service initialized');
        } catch (error) {
          logger.error('Failed to initialize APNS', { error });
        }
      }

      if (!this.fcmConfigured && !this.apnConfigured) {
        logger.warn('No push notification providers configured');
      }

    } catch (error) {
      logger.error('Failed to initialize push service', { error });
      throw error;
    }
  }

  async sendPushNotification(request: PushRequest): Promise<PushResponse> {
    try {
      logger.info('Sending push notification', {
        token: request.token.substring(0, 20) + '...',
        title: request.title,
        metadata: request.metadata
      });

      // Determine platform based on token format
      const platform = this.detectPlatform(request.token);
      
      let result: PushResponse;

      if (platform === 'android' || platform === 'web') {
        result = await this.sendViaFCM(request);
      } else if (platform === 'ios') {
        result = await this.sendViaAPNS(request);
      } else {
        // Try FCM first, then APNS if FCM fails
        result = await this.sendViaFCM(request);
        if (!result.success && this.apnConfigured) {
          result = await this.sendViaAPNS(request);
        }
      }

      if (result.success) {
        logger.info('Push notification sent successfully', {
          token: request.token.substring(0, 20) + '...',
          messageId: result.messageId,
          provider: result.provider
        });
      } else {
        logger.error('Push notification failed', {
          token: request.token.substring(0, 20) + '...',
          error: result.error,
          provider: result.provider
        });
      }

      return result;

    } catch (error) {
      logger.error('Push service error', {
        error,
        token: request.token.substring(0, 20) + '...',
        title: request.title
      });

      return {
        success: false,
        error: error.message,
        provider: 'unknown'
      };
    }
  }

  private async sendViaFCM(request: PushRequest): Promise<PushResponse> {
    try {
      if (!this.fcmConfigured || !this.fcmApp) {
        throw new Error('FCM not configured');
      }

      const messaging = admin.messaging(this.fcmApp);

      const message: admin.messaging.Message = {
        token: request.token,
        notification: {
          title: request.title,
          body: request.body,
          imageUrl: request.icon
        },
        data: request.data ? Object.fromEntries(
          Object.entries(request.data).map(([key, value]) => [key, String(value)])
        ) : undefined,
        android: {
          notification: {
            icon: request.icon,
            sound: request.sound || 'default',
            clickAction: request.actions?.[0]?.action,
            tag: request.metadata?.notificationId
          },
          priority: 'high',
          ttl: 3600000 // 1 hour
        },
        apns: {
          payload: {
            aps: {
              alert: {
                title: request.title,
                body: request.body
              },
              badge: request.badge,
              sound: request.sound || 'default'
            }
          }
        },
        webpush: {
          notification: {
            title: request.title,
            body: request.body,
            icon: request.icon,
            badge: request.badge?.toString(),
            actions: request.actions?.map(action => ({
              action: action.action,
              title: action.title,
              icon: action.icon
            }))
          },
          fcmOptions: {
            link: request.actions?.[0]?.action
          }
        }
      };

      const response = await messaging.send(message);

      return {
        success: true,
        messageId: response,
        provider: 'fcm'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        provider: 'fcm',
        errorCode: error.code
      };
    }
  }

  private async sendViaAPNS(request: PushRequest): Promise<PushResponse> {
    try {
      if (!this.apnConfigured || !this.apnProvider) {
        throw new Error('APNS not configured');
      }

      const notification = new apn.Notification();
      notification.alert = {
        title: request.title,
        body: request.body
      };
      notification.badge = request.badge;
      notification.sound = request.sound || 'default';
      notification.topic = config.push.apns.bundleId;
      notification.payload = request.data || {};
      notification.expiry = Math.floor(Date.now() / 1000) + 3600; // 1 hour

      const result = await this.apnProvider.send(notification, request.token);

      if (result.sent.length > 0) {
        return {
          success: true,
          messageId: result.sent[0].device,
          provider: 'apns'
        };
      } else if (result.failed.length > 0) {
        const failure = result.failed[0];
        return {
          success: false,
          error: failure.error?.message || 'APNS send failed',
          provider: 'apns',
          errorCode: failure.status
        };
      } else {
        return {
          success: false,
          error: 'Unknown APNS error',
          provider: 'apns'
        };
      }

    } catch (error) {
      return {
        success: false,
        error: error.message,
        provider: 'apns'
      };
    }
  }

  async sendBulkPushNotification(requests: PushRequest[]): Promise<PushResponse[]> {
    const results: PushResponse[] = [];

    // Group requests by platform for batch processing
    const fcmRequests = requests.filter(req => 
      this.detectPlatform(req.token) === 'android' || 
      this.detectPlatform(req.token) === 'web'
    );
    const apnsRequests = requests.filter(req => 
      this.detectPlatform(req.token) === 'ios'
    );

    // Process FCM requests in batch
    if (fcmRequests.length > 0 && this.fcmConfigured) {
      const fcmResults = await this.sendBulkViaFCM(fcmRequests);
      results.push(...fcmResults);
    }

    // Process APNS requests in batch
    if (apnsRequests.length > 0 && this.apnConfigured) {
      const apnsResults = await this.sendBulkViaAPNS(apnsRequests);
      results.push(...apnsResults);
    }

    return results;
  }

  private async sendBulkViaFCM(requests: PushRequest[]): Promise<PushResponse[]> {
    try {
      if (!this.fcmConfigured || !this.fcmApp) {
        throw new Error('FCM not configured');
      }

      const messaging = admin.messaging(this.fcmApp);
      const messages: admin.messaging.Message[] = requests.map(request => ({
        token: request.token,
        notification: {
          title: request.title,
          body: request.body,
          imageUrl: request.icon
        },
        data: request.data ? Object.fromEntries(
          Object.entries(request.data).map(([key, value]) => [key, String(value)])
        ) : undefined
      }));

      const response = await messaging.sendAll(messages);
      
      return response.responses.map((result, index) => ({
        success: result.success,
        messageId: result.messageId,
        error: result.error?.message,
        errorCode: result.error?.code,
        provider: 'fcm'
      }));

    } catch (error) {
      return requests.map(() => ({
        success: false,
        error: error.message,
        provider: 'fcm'
      }));
    }
  }

  private async sendBulkViaAPNS(requests: PushRequest[]): Promise<PushResponse[]> {
    const results: PushResponse[] = [];

    for (const request of requests) {
      const result = await this.sendViaAPNS(request);
      results.push(result);
    }

    return results;
  }

  async subscribeToTopic(token: string, topic: string): Promise<boolean> {
    try {
      if (!this.fcmConfigured || !this.fcmApp) {
        throw new Error('FCM not configured');
      }

      const messaging = admin.messaging(this.fcmApp);
      await messaging.subscribeToTopic([token], topic);
      
      logger.info('Token subscribed to topic', { token: token.substring(0, 20) + '...', topic });
      return true;

    } catch (error) {
      logger.error('Failed to subscribe to topic', { error, topic });
      return false;
    }
  }

  async unsubscribeFromTopic(token: string, topic: string): Promise<boolean> {
    try {
      if (!this.fcmConfigured || !this.fcmApp) {
        throw new Error('FCM not configured');
      }

      const messaging = admin.messaging(this.fcmApp);
      await messaging.unsubscribeFromTopic([token], topic);
      
      logger.info('Token unsubscribed from topic', { token: token.substring(0, 20) + '...', topic });
      return true;

    } catch (error) {
      logger.error('Failed to unsubscribe from topic', { error, topic });
      return false;
    }
  }

  async sendToTopic(topic: string, notification: {
    title: string;
    body: string;
    data?: Record<string, any>;
  }): Promise<PushResponse> {
    try {
      if (!this.fcmConfigured || !this.fcmApp) {
        throw new Error('FCM not configured');
      }

      const messaging = admin.messaging(this.fcmApp);
      const message: admin.messaging.Message = {
        topic,
        notification: {
          title: notification.title,
          body: notification.body
        },
        data: notification.data ? Object.fromEntries(
          Object.entries(notification.data).map(([key, value]) => [key, String(value)])
        ) : undefined
      };

      const response = await messaging.send(message);

      return {
        success: true,
        messageId: response,
        provider: 'fcm'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        provider: 'fcm'
      };
    }
  }

  async validateToken(token: string): Promise<boolean> {
    try {
      // Try to send a test message to validate the token
      const testResult = await this.sendPushNotification({
        token,
        title: 'Test',
        body: 'Token validation',
        data: { test: 'true' }
      });

      return testResult.success;

    } catch (error) {
      logger.warn('Token validation failed', { error, token: token.substring(0, 20) + '...' });
      return false;
    }
  }

  private detectPlatform(token: string): 'android' | 'ios' | 'web' | 'unknown' {
    // FCM tokens are typically longer and contain specific patterns
    if (token.length > 140 && token.includes(':')) {
      return 'android';
    }
    
    // APNS tokens are typically 64 characters of hex
    if (token.length === 64 && /^[a-fA-F0-9]+$/.test(token)) {
      return 'ios';
    }
    
    // Web push tokens are usually very long
    if (token.length > 200) {
      return 'web';
    }
    
    return 'unknown';
  }

  async getProviderStatus(): Promise<{
    fcm: { available: boolean; configured: boolean };
    apns: { available: boolean; configured: boolean };
  }> {
    return {
      fcm: {
        available: this.fcmConfigured,
        configured: this.fcmConfigured
      },
      apns: {
        available: this.apnConfigured,
        configured: this.apnConfigured
      }
    };
  }

  async getStats(): Promise<{
    totalSent: number;
    successRate: number;
    lastSent?: Date;
    providers: string[];
  }> {
    // This would typically be implemented with a metrics store
    const providers = [];
    if (this.fcmConfigured) providers.push('fcm');
    if (this.apnConfigured) providers.push('apns');

    return {
      totalSent: 0,
      successRate: 0,
      providers
    };
  }

  async close(): Promise<void> {
    try {
      if (this.apnProvider) {
        this.apnProvider.shutdown();
        logger.info('APNS provider closed');
      }
      
      if (this.fcmApp) {
        await this.fcmApp.delete();
        logger.info('FCM app closed');
      }
    } catch (error) {
      logger.error('Error closing push service', { error });
    }
  }
}