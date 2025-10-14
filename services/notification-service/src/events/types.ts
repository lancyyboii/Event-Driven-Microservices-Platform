export interface BaseEvent {
  id: string;
  type: string;
  timestamp: Date;
  source: string;
  version: string;
  correlationId?: string;
  userId?: string;
  metadata?: Record<string, any>;
}

// User Events
export interface UserCreatedEvent extends BaseEvent {
  type: 'user.created';
  data: {
    userId: string;
    email: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    preferences?: {
      language?: string;
      timezone?: string;
      channels?: {
        email?: boolean;
        sms?: boolean;
        push?: boolean;
        inApp?: boolean;
      };
    };
  };
}

export interface UserUpdatedEvent extends BaseEvent {
  type: 'user.updated';
  data: {
    userId: string;
    changes: {
      email?: string;
      phone?: string;
      firstName?: string;
      lastName?: string;
      preferences?: any;
    };
    previousValues?: Record<string, any>;
  };
}

export interface UserDeletedEvent extends BaseEvent {
  type: 'user.deleted';
  data: {
    userId: string;
    email: string;
    deletedAt: Date;
  };
}

// Order Events
export interface OrderCreatedEvent extends BaseEvent {
  type: 'order.created';
  data: {
    orderId: string;
    userId: string;
    customerEmail: string;
    customerPhone?: string;
    orderNumber: string;
    totalAmount: number;
    currency: string;
    items: Array<{
      productId: string;
      name: string;
      quantity: number;
      price: number;
    }>;
    shippingAddress?: {
      street: string;
      city: string;
      state: string;
      zipCode: string;
      country: string;
    };
  };
}

export interface OrderUpdatedEvent extends BaseEvent {
  type: 'order.updated';
  data: {
    orderId: string;
    userId: string;
    status: string;
    previousStatus: string;
    orderNumber: string;
    trackingNumber?: string;
    estimatedDelivery?: Date;
  };
}

export interface OrderCancelledEvent extends BaseEvent {
  type: 'order.cancelled';
  data: {
    orderId: string;
    userId: string;
    orderNumber: string;
    reason: string;
    refundAmount?: number;
    cancelledAt: Date;
  };
}

export interface OrderShippedEvent extends BaseEvent {
  type: 'order.shipped';
  data: {
    orderId: string;
    userId: string;
    orderNumber: string;
    trackingNumber: string;
    carrier: string;
    estimatedDelivery: Date;
    shippingAddress: {
      street: string;
      city: string;
      state: string;
      zipCode: string;
      country: string;
    };
  };
}

export interface OrderDeliveredEvent extends BaseEvent {
  type: 'order.delivered';
  data: {
    orderId: string;
    userId: string;
    orderNumber: string;
    deliveredAt: Date;
    signedBy?: string;
  };
}

// Payment Events
export interface PaymentProcessedEvent extends BaseEvent {
  type: 'payment.processed';
  data: {
    paymentId: string;
    orderId: string;
    userId: string;
    amount: number;
    currency: string;
    method: string;
    status: 'success' | 'failed' | 'pending';
    transactionId?: string;
    failureReason?: string;
  };
}

export interface PaymentRefundedEvent extends BaseEvent {
  type: 'payment.refunded';
  data: {
    paymentId: string;
    orderId: string;
    userId: string;
    refundAmount: number;
    currency: string;
    reason: string;
    refundId: string;
  };
}

// Inventory Events
export interface InventoryLowStockEvent extends BaseEvent {
  type: 'inventory.low_stock';
  data: {
    productId: string;
    productName: string;
    currentStock: number;
    threshold: number;
    warehouseId?: string;
  };
}

export interface InventoryOutOfStockEvent extends BaseEvent {
  type: 'inventory.out_of_stock';
  data: {
    productId: string;
    productName: string;
    warehouseId?: string;
    lastStockUpdate: Date;
  };
}

// Security Events
export interface SecurityAlertEvent extends BaseEvent {
  type: 'security.alert';
  data: {
    alertType: 'suspicious_login' | 'multiple_failed_attempts' | 'unusual_activity' | 'data_breach';
    userId?: string;
    ipAddress?: string;
    userAgent?: string;
    location?: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    additionalData?: Record<string, any>;
  };
}

export interface PasswordResetRequestedEvent extends BaseEvent {
  type: 'security.password_reset_requested';
  data: {
    userId: string;
    email: string;
    resetToken: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  };
}

// System Events
export interface SystemMaintenanceEvent extends BaseEvent {
  type: 'system.maintenance';
  data: {
    maintenanceType: 'scheduled' | 'emergency';
    startTime: Date;
    endTime: Date;
    affectedServices: string[];
    description: string;
    severity: 'low' | 'medium' | 'high';
  };
}

export interface SystemErrorEvent extends BaseEvent {
  type: 'system.error';
  data: {
    service: string;
    errorType: string;
    errorMessage: string;
    stackTrace?: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    affectedUsers?: number;
    additionalData?: Record<string, any>;
  };
}

// Notification Events (outbound)
export interface NotificationSentEvent extends BaseEvent {
  type: 'notification.sent';
  data: {
    notificationId: string;
    userId: string;
    channel: 'email' | 'sms' | 'push' | 'inApp';
    templateId?: string;
    status: 'sent' | 'failed' | 'pending';
    deliveryAttempts: number;
    sentAt?: Date;
    failureReason?: string;
  };
}

export interface NotificationDeliveredEvent extends BaseEvent {
  type: 'notification.delivered';
  data: {
    notificationId: string;
    userId: string;
    channel: 'email' | 'sms' | 'push' | 'inApp';
    deliveredAt: Date;
    deliveryId?: string;
  };
}

export interface NotificationFailedEvent extends BaseEvent {
  type: 'notification.failed';
  data: {
    notificationId: string;
    userId: string;
    channel: 'email' | 'sms' | 'push' | 'inApp';
    failureReason: string;
    retryCount: number;
    maxRetries: number;
    willRetry: boolean;
    nextRetryAt?: Date;
  };
}

export interface NotificationClickedEvent extends BaseEvent {
  type: 'notification.clicked';
  data: {
    notificationId: string;
    userId: string;
    channel: 'email' | 'sms' | 'push' | 'inApp';
    clickedAt: Date;
    clickUrl?: string;
    deviceInfo?: {
      platform: string;
      browser?: string;
      os?: string;
    };
  };
}

// Union type for all events
export type DomainEvent = 
  | UserCreatedEvent
  | UserUpdatedEvent
  | UserDeletedEvent
  | OrderCreatedEvent
  | OrderUpdatedEvent
  | OrderCancelledEvent
  | OrderShippedEvent
  | OrderDeliveredEvent
  | PaymentProcessedEvent
  | PaymentRefundedEvent
  | InventoryLowStockEvent
  | InventoryOutOfStockEvent
  | SecurityAlertEvent
  | PasswordResetRequestedEvent
  | SystemMaintenanceEvent
  | SystemErrorEvent
  | NotificationSentEvent
  | NotificationDeliveredEvent
  | NotificationFailedEvent
  | NotificationClickedEvent;

// Event handler interface
export interface EventHandler<T extends BaseEvent = BaseEvent> {
  handle(event: T): Promise<void>;
}

// Event publisher interface
export interface EventPublisher {
  publish(event: BaseEvent): Promise<void>;
  publishBatch(events: BaseEvent[]): Promise<void>;
}

// Event subscriber interface
export interface EventSubscriber {
  subscribe<T extends BaseEvent>(
    eventType: string,
    handler: EventHandler<T>
  ): Promise<void>;
  unsubscribe(eventType: string): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

// Event store interface
export interface EventStore {
  save(event: BaseEvent): Promise<void>;
  saveBatch(events: BaseEvent[]): Promise<void>;
  getEvents(
    filters: {
      eventType?: string;
      userId?: string;
      correlationId?: string;
      fromTimestamp?: Date;
      toTimestamp?: Date;
    },
    options?: {
      limit?: number;
      offset?: number;
      orderBy?: 'asc' | 'desc';
    }
  ): Promise<BaseEvent[]>;
  getEventById(eventId: string): Promise<BaseEvent | null>;
}