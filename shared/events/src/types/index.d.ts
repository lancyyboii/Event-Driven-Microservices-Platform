export interface BaseEvent {
    eventId: string;
    aggregateId: string;
    aggregateVersion: number;
    timestamp: number;
    correlationId?: string;
    causationId?: string;
    metadata: EventMetadata;
}
export interface EventMetadata {
    source: string;
    version: string;
    traceId?: string;
    spanId?: string;
}
export declare enum UserEventType {
    USER_CREATED = "USER_CREATED",
    USER_UPDATED = "USER_UPDATED",
    USER_DELETED = "USER_DELETED",
    USER_ACTIVATED = "USER_ACTIVATED",
    USER_DEACTIVATED = "USER_DEACTIVATED",
    USER_LOGIN = "USER_LOGIN",
    USER_LOGOUT = "USER_LOGOUT",
    USER_PASSWORD_CHANGED = "USER_PASSWORD_CHANGED",
    USER_PROFILE_UPDATED = "USER_PROFILE_UPDATED"
}
export declare enum UserRole {
    ADMIN = "ADMIN",
    USER = "USER",
    MODERATOR = "MODERATOR"
}
export interface UserEventData {
    userId: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    role?: UserRole;
    isActive?: boolean;
    previousData?: {
        email?: string;
        firstName?: string;
        lastName?: string;
        role?: UserRole;
        isActive?: boolean;
    };
}
export interface UserEvent extends BaseEvent {
    eventType: UserEventType;
    data: UserEventData;
}
export declare enum OrderEventType {
    ORDER_CREATED = "ORDER_CREATED",
    ORDER_UPDATED = "ORDER_UPDATED",
    ORDER_CANCELLED = "ORDER_CANCELLED",
    ORDER_CONFIRMED = "ORDER_CONFIRMED",
    ORDER_SHIPPED = "ORDER_SHIPPED",
    ORDER_DELIVERED = "ORDER_DELIVERED",
    ORDER_PAYMENT_PENDING = "ORDER_PAYMENT_PENDING",
    ORDER_PAYMENT_COMPLETED = "ORDER_PAYMENT_COMPLETED",
    ORDER_PAYMENT_FAILED = "ORDER_PAYMENT_FAILED",
    ORDER_REFUNDED = "ORDER_REFUNDED",
    ORDER_ITEM_ADDED = "ORDER_ITEM_ADDED",
    ORDER_ITEM_REMOVED = "ORDER_ITEM_REMOVED",
    ORDER_ITEM_UPDATED = "ORDER_ITEM_UPDATED"
}
export declare enum OrderStatus {
    PENDING = "PENDING",
    CONFIRMED = "CONFIRMED",
    PROCESSING = "PROCESSING",
    SHIPPED = "SHIPPED",
    DELIVERED = "DELIVERED",
    CANCELLED = "CANCELLED",
    REFUNDED = "REFUNDED"
}
export interface OrderItem {
    productId: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
}
export interface Address {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
}
export interface OrderEventData {
    orderId: string;
    userId: string;
    status?: OrderStatus;
    totalAmount?: number;
    currency?: string;
    items?: OrderItem[];
    shippingAddress?: Address;
    paymentMethod?: string;
    previousStatus?: OrderStatus;
}
export interface OrderEvent extends BaseEvent {
    eventType: OrderEventType;
    data: OrderEventData;
}
export declare enum ProductEventType {
    PRODUCT_CREATED = "PRODUCT_CREATED",
    PRODUCT_UPDATED = "PRODUCT_UPDATED",
    PRODUCT_DELETED = "PRODUCT_DELETED",
    PRODUCT_ACTIVATED = "PRODUCT_ACTIVATED",
    PRODUCT_DEACTIVATED = "PRODUCT_DEACTIVATED",
    PRODUCT_PRICE_CHANGED = "PRODUCT_PRICE_CHANGED",
    PRODUCT_INVENTORY_UPDATED = "PRODUCT_INVENTORY_UPDATED",
    PRODUCT_VIEWED = "PRODUCT_VIEWED",
    PRODUCT_PURCHASED = "PRODUCT_PURCHASED",
    INVENTORY_RESERVED = "INVENTORY_RESERVED",
    INVENTORY_RELEASED = "INVENTORY_RELEASED",
    INVENTORY_RESTOCKED = "INVENTORY_RESTOCKED"
}
export interface InventoryData {
    quantity: number;
    reservedQuantity: number;
    reorderLevel: number;
}
export interface ProductEventData {
    productId: string;
    sku?: string;
    name?: string;
    description?: string;
    price?: number;
    currency?: string;
    category?: string;
    isActive?: boolean;
    inventory?: InventoryData;
    userId?: string;
    quantity?: number;
    previousPrice?: number;
    previousQuantity?: number;
}
export interface ProductEvent extends BaseEvent {
    eventType: ProductEventType;
    data: ProductEventData;
}
export declare enum PaymentEventType {
    PAYMENT_CREATED = "PAYMENT_CREATED",
    PAYMENT_PENDING = "PAYMENT_PENDING",
    PAYMENT_COMPLETED = "PAYMENT_COMPLETED",
    PAYMENT_FAILED = "PAYMENT_FAILED",
    PAYMENT_REFUNDED = "PAYMENT_REFUNDED",
    PAYMENT_CANCELLED = "PAYMENT_CANCELLED",
    PAYMENT_DISPUTED = "PAYMENT_DISPUTED",
    PAYMENT_DISPUTE_RESOLVED = "PAYMENT_DISPUTE_RESOLVED"
}
export declare enum PaymentStatus {
    PENDING = "PENDING",
    COMPLETED = "COMPLETED",
    FAILED = "FAILED",
    REFUNDED = "REFUNDED",
    CANCELLED = "CANCELLED",
    DISPUTED = "DISPUTED"
}
export declare enum PaymentMethod {
    CREDIT_CARD = "CREDIT_CARD",
    DEBIT_CARD = "DEBIT_CARD",
    PAYPAL = "PAYPAL",
    BANK_TRANSFER = "BANK_TRANSFER",
    CRYPTO = "CRYPTO",
    GIFT_CARD = "GIFT_CARD"
}
export interface PaymentEventData {
    paymentId: string;
    orderId: string;
    userId: string;
    amount: number;
    currency: string;
    status?: PaymentStatus;
    paymentMethod?: PaymentMethod;
    paymentGateway?: string;
    transactionId?: string;
    errorCode?: string;
    errorMessage?: string;
    previousStatus?: PaymentStatus;
}
export interface PaymentEvent extends BaseEvent {
    eventType: PaymentEventType;
    data: PaymentEventData;
}
export declare enum NotificationEventType {
    NOTIFICATION_REQUESTED = "NOTIFICATION_REQUESTED",
    NOTIFICATION_SENT = "NOTIFICATION_SENT",
    NOTIFICATION_FAILED = "NOTIFICATION_FAILED",
    NOTIFICATION_DELIVERED = "NOTIFICATION_DELIVERED",
    NOTIFICATION_OPENED = "NOTIFICATION_OPENED",
    NOTIFICATION_CLICKED = "NOTIFICATION_CLICKED",
    NOTIFICATION_UNSUBSCRIBED = "NOTIFICATION_UNSUBSCRIBED"
}
export declare enum NotificationChannel {
    EMAIL = "EMAIL",
    SMS = "SMS",
    PUSH = "PUSH",
    IN_APP = "IN_APP",
    WEBHOOK = "WEBHOOK"
}
export declare enum NotificationPriority {
    LOW = "LOW",
    NORMAL = "NORMAL",
    HIGH = "HIGH",
    URGENT = "URGENT"
}
export interface NotificationEventData {
    notificationId: string;
    userId: string;
    channel: NotificationChannel;
    template?: string;
    subject?: string;
    content: string;
    priority: NotificationPriority;
    scheduledAt?: number;
    sentAt?: number;
    deliveredAt?: number;
    openedAt?: number;
    clickedAt?: number;
    failureReason?: string;
    retryCount?: number;
    metadata?: Record<string, any>;
}
export interface NotificationEvent extends BaseEvent {
    eventType: NotificationEventType;
    data: NotificationEventData;
}
export declare enum AnalyticsEventType {
    PAGE_VIEW = "PAGE_VIEW",
    USER_SIGNUP = "USER_SIGNUP",
    USER_LOGIN = "USER_LOGIN",
    PRODUCT_VIEW = "PRODUCT_VIEW",
    PRODUCT_SEARCH = "PRODUCT_SEARCH",
    CART_ADD = "CART_ADD",
    CART_REMOVE = "CART_REMOVE",
    CHECKOUT_START = "CHECKOUT_START",
    CHECKOUT_COMPLETE = "CHECKOUT_COMPLETE",
    PURCHASE_COMPLETE = "PURCHASE_COMPLETE",
    CUSTOM_EVENT = "CUSTOM_EVENT"
}
export interface AnalyticsEventData {
    userId?: string;
    sessionId: string;
    eventName: string;
    properties: Record<string, any>;
    page?: {
        url: string;
        title: string;
        referrer?: string;
    };
    device?: {
        type: string;
        os: string;
        browser: string;
        userAgent: string;
    };
    location?: {
        country?: string;
        region?: string;
        city?: string;
        ip?: string;
    };
}
export interface AnalyticsEvent extends BaseEvent {
    eventType: AnalyticsEventType;
    data: AnalyticsEventData;
}
export type DomainEvent = UserEvent | OrderEvent | ProductEvent | PaymentEvent | NotificationEvent | AnalyticsEvent;
export interface EventPublisher {
    publish(event: DomainEvent): Promise<void>;
    publishBatch(events: DomainEvent[]): Promise<void>;
}
export interface EventHandler<T extends DomainEvent = DomainEvent> {
    handle(event: T): Promise<void>;
    canHandle(eventType: string): boolean;
}
export interface EventStore {
    saveEvent(event: DomainEvent): Promise<void>;
    saveEvents(events: DomainEvent[]): Promise<void>;
    getEvents(aggregateId: string, fromVersion?: number): Promise<DomainEvent[]>;
    getEventsByType(eventType: string, limit?: number): Promise<DomainEvent[]>;
}
export interface SagaStep {
    execute(event: DomainEvent): Promise<DomainEvent[]>;
    compensate(event: DomainEvent): Promise<DomainEvent[]>;
}
export interface Saga {
    steps: SagaStep[];
    execute(initialEvent: DomainEvent): Promise<void>;
}
export interface Command {
    commandId: string;
    aggregateId: string;
    timestamp: number;
    correlationId?: string;
    metadata: EventMetadata;
}
export interface CommandHandler<T extends Command = Command> {
    handle(command: T): Promise<DomainEvent[]>;
    canHandle(commandType: string): boolean;
}
export interface Query {
    queryId: string;
    timestamp: number;
    correlationId?: string;
}
export interface QueryHandler<T extends Query = Query, R = any> {
    handle(query: T): Promise<R>;
    canHandle(queryType: string): boolean;
}
//# sourceMappingURL=index.d.ts.map