import { v4 as uuidv4 } from 'uuid';
import { NotificationType, NotificationCategory } from './notification';

export interface NotificationChannelPreference {
  enabled: boolean;
  quietHours?: {
    enabled: boolean;
    startTime: string; // HH:mm format
    endTime: string; // HH:mm format
    timezone: string;
  };
  frequency?: {
    immediate: boolean;
    digest: boolean;
    digestFrequency?: 'daily' | 'weekly' | 'monthly';
    digestTime?: string; // HH:mm format
  };
}

export interface CategoryPreferences {
  [NotificationCategory.TRANSACTIONAL]: NotificationChannelPreference;
  [NotificationCategory.PROMOTIONAL]: NotificationChannelPreference;
  [NotificationCategory.SYSTEM]: NotificationChannelPreference;
  [NotificationCategory.SECURITY]: NotificationChannelPreference;
  [NotificationCategory.MARKETING]: NotificationChannelPreference;
}

export interface ChannelPreferences {
  [NotificationType.EMAIL]: CategoryPreferences;
  [NotificationType.SMS]: CategoryPreferences;
  [NotificationType.PUSH]: CategoryPreferences;
  [NotificationType.IN_APP]: CategoryPreferences;
}

export interface DeviceInfo {
  id: string;
  type: 'mobile' | 'desktop' | 'tablet' | 'web';
  platform: string; // iOS, Android, Windows, macOS, etc.
  token?: string; // Push notification token
  name?: string; // User-defined device name
  lastSeen: Date;
  isActive: boolean;
}

export interface ContactInfo {
  email?: string;
  phone?: string;
  verified: {
    email: boolean;
    phone: boolean;
  };
  verificationTokens?: {
    email?: string;
    phone?: string;
  };
}

export interface UserPreferences {
  id: string;
  userId: string;
  
  // Contact information
  contactInfo: ContactInfo;
  
  // Language and locale
  language: string;
  timezone: string;
  locale: string;
  
  // Channel preferences
  preferences: ChannelPreferences;
  
  // Global settings
  globalSettings: {
    enabled: boolean;
    doNotDisturb: boolean;
    doNotDisturbSchedule?: {
      enabled: boolean;
      startTime: string;
      endTime: string;
      timezone: string;
      daysOfWeek: number[]; // 0-6, Sunday = 0
    };
  };
  
  // Device management
  devices: DeviceInfo[];
  
  // Subscription management
  subscriptions: {
    newsletters: boolean;
    productUpdates: boolean;
    securityAlerts: boolean;
    marketingEmails: boolean;
    smsAlerts: boolean;
    pushNotifications: boolean;
  };
  
  // Unsubscribe tokens
  unsubscribeTokens: {
    global?: string;
    email?: string;
    sms?: string;
    marketing?: string;
  };
  
  // Metadata
  metadata?: {
    source?: string;
    tags?: string[];
    customData?: Record<string, any>;
  };
  
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  lastNotificationAt?: Date;
}

export class UserPreferencesModel {
  private preferences: Map<string, UserPreferences> = new Map();

  create(data: Partial<UserPreferences>): UserPreferences {
    const userPreferences: UserPreferences = {
      id: data.id || uuidv4(),
      userId: data.userId || '',
      contactInfo: {
        verified: { email: false, phone: false },
        ...data.contactInfo
      },
      language: data.language || 'en',
      timezone: data.timezone || 'UTC',
      locale: data.locale || 'en-US',
      preferences: data.preferences || this.getDefaultChannelPreferences(),
      globalSettings: {
        enabled: true,
        doNotDisturb: false,
        ...data.globalSettings
      },
      devices: data.devices || [],
      subscriptions: {
        newsletters: true,
        productUpdates: true,
        securityAlerts: true,
        marketingEmails: false,
        smsAlerts: false,
        pushNotifications: true,
        ...data.subscriptions
      },
      unsubscribeTokens: {
        global: uuidv4(),
        email: uuidv4(),
        sms: uuidv4(),
        marketing: uuidv4(),
        ...data.unsubscribeTokens
      },
      metadata: data.metadata,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastNotificationAt: data.lastNotificationAt
    };

    this.preferences.set(userPreferences.userId, userPreferences);
    return userPreferences;
  }

  findByUserId(userId: string): UserPreferences | undefined {
    return this.preferences.get(userId);
  }

  findById(id: string): UserPreferences | undefined {
    return Array.from(this.preferences.values()).find(pref => pref.id === id);
  }

  findByEmail(email: string): UserPreferences | undefined {
    return Array.from(this.preferences.values()).find(
      pref => pref.contactInfo.email === email
    );
  }

  findByPhone(phone: string): UserPreferences | undefined {
    return Array.from(this.preferences.values()).find(
      pref => pref.contactInfo.phone === phone
    );
  }

  findByUnsubscribeToken(token: string): UserPreferences | undefined {
    return Array.from(this.preferences.values()).find(pref =>
      Object.values(pref.unsubscribeTokens).includes(token)
    );
  }

  update(userId: string, updates: Partial<UserPreferences>): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const updatedPreferences = {
      ...userPreferences,
      ...updates,
      id: userPreferences.id, // Prevent ID changes
      userId: userPreferences.userId, // Prevent userId changes
      updatedAt: new Date()
    };

    this.preferences.set(userId, updatedPreferences);
    return updatedPreferences;
  }

  updateContactInfo(userId: string, contactInfo: Partial<ContactInfo>): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const updatedContactInfo = {
      ...userPreferences.contactInfo,
      ...contactInfo
    };

    return this.update(userId, { contactInfo: updatedContactInfo });
  }

  updateChannelPreference(
    userId: string,
    channel: NotificationType,
    category: NotificationCategory,
    preference: Partial<NotificationChannelPreference>
  ): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const updatedPreferences = {
      ...userPreferences.preferences,
      [channel]: {
        ...userPreferences.preferences[channel],
        [category]: {
          ...userPreferences.preferences[channel][category],
          ...preference
        }
      }
    };

    return this.update(userId, { preferences: updatedPreferences });
  }

  addDevice(userId: string, device: Omit<DeviceInfo, 'id' | 'lastSeen' | 'isActive'>): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const newDevice: DeviceInfo = {
      id: uuidv4(),
      lastSeen: new Date(),
      isActive: true,
      ...device
    };

    const devices = [...userPreferences.devices, newDevice];
    return this.update(userId, { devices });
  }

  updateDevice(userId: string, deviceId: string, updates: Partial<DeviceInfo>): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const devices = userPreferences.devices.map(device =>
      device.id === deviceId
        ? { ...device, ...updates, lastSeen: new Date() }
        : device
    );

    return this.update(userId, { devices });
  }

  removeDevice(userId: string, deviceId: string): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const devices = userPreferences.devices.filter(device => device.id !== deviceId);
    return this.update(userId, { devices });
  }

  verifyContact(userId: string, type: 'email' | 'phone'): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const contactInfo = {
      ...userPreferences.contactInfo,
      verified: {
        ...userPreferences.contactInfo.verified,
        [type]: true
      }
    };

    // Remove verification token
    if (contactInfo.verificationTokens) {
      delete contactInfo.verificationTokens[type];
    }

    return this.update(userId, { contactInfo });
  }

  setVerificationToken(userId: string, type: 'email' | 'phone', token: string): UserPreferences | undefined {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return undefined;
    }

    const contactInfo = {
      ...userPreferences.contactInfo,
      verificationTokens: {
        ...userPreferences.contactInfo.verificationTokens,
        [type]: token
      }
    };

    return this.update(userId, { contactInfo });
  }

  updateLastNotification(userId: string): UserPreferences | undefined {
    return this.update(userId, { lastNotificationAt: new Date() });
  }

  canReceiveNotification(
    userId: string,
    channel: NotificationType,
    category: NotificationCategory
  ): boolean {
    const userPreferences = this.preferences.get(userId);
    if (!userPreferences) {
      return false;
    }

    // Check global settings
    if (!userPreferences.globalSettings.enabled) {
      return false;
    }

    // Check do not disturb
    if (userPreferences.globalSettings.doNotDisturb) {
      if (this.isInDoNotDisturbPeriod(userPreferences)) {
        // Only allow security notifications during DND
        return category === NotificationCategory.SECURITY;
      }
    }

    // Check channel and category preferences
    const channelPreference = userPreferences.preferences[channel]?.[category];
    if (!channelPreference?.enabled) {
      return false;
    }

    // Check quiet hours
    if (channelPreference.quietHours?.enabled) {
      if (this.isInQuietHours(channelPreference.quietHours)) {
        return false;
      }
    }

    // Check contact verification for email and SMS
    if (channel === NotificationType.EMAIL && !userPreferences.contactInfo.verified.email) {
      return false;
    }
    if (channel === NotificationType.SMS && !userPreferences.contactInfo.verified.phone) {
      return false;
    }

    return true;
  }

  private isInDoNotDisturbPeriod(userPreferences: UserPreferences): boolean {
    const dndSchedule = userPreferences.globalSettings.doNotDisturbSchedule;
    if (!dndSchedule?.enabled) {
      return false;
    }

    const now = new Date();
    const currentDay = now.getDay();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // Check if current day is in DND schedule
    if (!dndSchedule.daysOfWeek.includes(currentDay)) {
      return false;
    }

    // Check if current time is in DND period
    return this.isTimeInRange(currentTime, dndSchedule.startTime, dndSchedule.endTime);
  }

  private isInQuietHours(quietHours: NonNullable<NotificationChannelPreference['quietHours']>): boolean {
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    return this.isTimeInRange(currentTime, quietHours.startTime, quietHours.endTime);
  }

  private isTimeInRange(currentTime: string, startTime: string, endTime: string): boolean {
    if (startTime <= endTime) {
      // Same day range (e.g., 09:00 to 17:00)
      return currentTime >= startTime && currentTime <= endTime;
    } else {
      // Overnight range (e.g., 22:00 to 06:00)
      return currentTime >= startTime || currentTime <= endTime;
    }
  }

  private getDefaultChannelPreferences(): ChannelPreferences {
    const defaultChannelPreference: NotificationChannelPreference = {
      enabled: true,
      quietHours: {
        enabled: false,
        startTime: '22:00',
        endTime: '08:00',
        timezone: 'UTC'
      },
      frequency: {
        immediate: true,
        digest: false,
        digestFrequency: 'daily',
        digestTime: '09:00'
      }
    };

    const defaultCategoryPreferences: CategoryPreferences = {
      [NotificationCategory.TRANSACTIONAL]: { ...defaultChannelPreference },
      [NotificationCategory.PROMOTIONAL]: { ...defaultChannelPreference, enabled: false },
      [NotificationCategory.SYSTEM]: { ...defaultChannelPreference },
      [NotificationCategory.SECURITY]: { ...defaultChannelPreference },
      [NotificationCategory.MARKETING]: { ...defaultChannelPreference, enabled: false }
    };

    return {
      [NotificationType.EMAIL]: { ...defaultCategoryPreferences },
      [NotificationType.SMS]: {
        ...defaultCategoryPreferences,
        [NotificationCategory.PROMOTIONAL]: { ...defaultChannelPreference, enabled: false },
        [NotificationCategory.MARKETING]: { ...defaultChannelPreference, enabled: false }
      },
      [NotificationType.PUSH]: { ...defaultCategoryPreferences },
      [NotificationType.IN_APP]: { ...defaultCategoryPreferences }
    };
  }

  delete(userId: string): boolean {
    return this.preferences.delete(userId);
  }

  getStats(): {
    total: number;
    verified: { email: number; phone: number };
    byLanguage: Record<string, number>;
    byTimezone: Record<string, number>;
    subscriptions: Record<keyof UserPreferences['subscriptions'], number>;
  } {
    const preferences = Array.from(this.preferences.values());
    
    const byLanguage: Record<string, number> = {};
    const byTimezone: Record<string, number> = {};
    const subscriptions = {
      newsletters: 0,
      productUpdates: 0,
      securityAlerts: 0,
      marketingEmails: 0,
      smsAlerts: 0,
      pushNotifications: 0
    };

    let verifiedEmail = 0;
    let verifiedPhone = 0;

    preferences.forEach(pref => {
      // Count verified contacts
      if (pref.contactInfo.verified.email) verifiedEmail++;
      if (pref.contactInfo.verified.phone) verifiedPhone++;

      // Count by language
      byLanguage[pref.language] = (byLanguage[pref.language] || 0) + 1;

      // Count by timezone
      byTimezone[pref.timezone] = (byTimezone[pref.timezone] || 0) + 1;

      // Count subscriptions
      Object.keys(subscriptions).forEach(key => {
        if (pref.subscriptions[key as keyof typeof subscriptions]) {
          subscriptions[key as keyof typeof subscriptions]++;
        }
      });
    });

    return {
      total: preferences.length,
      verified: { email: verifiedEmail, phone: verifiedPhone },
      byLanguage,
      byTimezone,
      subscriptions
    };
  }

  clear(): void {
    this.preferences.clear();
  }

  getAll(): UserPreferences[] {
    return Array.from(this.preferences.values());
  }
}

export const userPreferencesModel = new UserPreferencesModel();