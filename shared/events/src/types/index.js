"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AnalyticsEventType = exports.NotificationPriority = exports.NotificationChannel = exports.NotificationEventType = exports.PaymentMethod = exports.PaymentStatus = exports.PaymentEventType = exports.ProductEventType = exports.OrderStatus = exports.OrderEventType = exports.UserRole = exports.UserEventType = void 0;
var UserEventType;
(function (UserEventType) {
    UserEventType["USER_CREATED"] = "USER_CREATED";
    UserEventType["USER_UPDATED"] = "USER_UPDATED";
    UserEventType["USER_DELETED"] = "USER_DELETED";
    UserEventType["USER_ACTIVATED"] = "USER_ACTIVATED";
    UserEventType["USER_DEACTIVATED"] = "USER_DEACTIVATED";
    UserEventType["USER_LOGIN"] = "USER_LOGIN";
    UserEventType["USER_LOGOUT"] = "USER_LOGOUT";
    UserEventType["USER_PASSWORD_CHANGED"] = "USER_PASSWORD_CHANGED";
    UserEventType["USER_PROFILE_UPDATED"] = "USER_PROFILE_UPDATED";
})(UserEventType || (exports.UserEventType = UserEventType = {}));
var UserRole;
(function (UserRole) {
    UserRole["ADMIN"] = "ADMIN";
    UserRole["USER"] = "USER";
    UserRole["MODERATOR"] = "MODERATOR";
})(UserRole || (exports.UserRole = UserRole = {}));
var OrderEventType;
(function (OrderEventType) {
    OrderEventType["ORDER_CREATED"] = "ORDER_CREATED";
    OrderEventType["ORDER_UPDATED"] = "ORDER_UPDATED";
    OrderEventType["ORDER_CANCELLED"] = "ORDER_CANCELLED";
    OrderEventType["ORDER_CONFIRMED"] = "ORDER_CONFIRMED";
    OrderEventType["ORDER_SHIPPED"] = "ORDER_SHIPPED";
    OrderEventType["ORDER_DELIVERED"] = "ORDER_DELIVERED";
    OrderEventType["ORDER_PAYMENT_PENDING"] = "ORDER_PAYMENT_PENDING";
    OrderEventType["ORDER_PAYMENT_COMPLETED"] = "ORDER_PAYMENT_COMPLETED";
    OrderEventType["ORDER_PAYMENT_FAILED"] = "ORDER_PAYMENT_FAILED";
    OrderEventType["ORDER_REFUNDED"] = "ORDER_REFUNDED";
    OrderEventType["ORDER_ITEM_ADDED"] = "ORDER_ITEM_ADDED";
    OrderEventType["ORDER_ITEM_REMOVED"] = "ORDER_ITEM_REMOVED";
    OrderEventType["ORDER_ITEM_UPDATED"] = "ORDER_ITEM_UPDATED";
})(OrderEventType || (exports.OrderEventType = OrderEventType = {}));
var OrderStatus;
(function (OrderStatus) {
    OrderStatus["PENDING"] = "PENDING";
    OrderStatus["CONFIRMED"] = "CONFIRMED";
    OrderStatus["PROCESSING"] = "PROCESSING";
    OrderStatus["SHIPPED"] = "SHIPPED";
    OrderStatus["DELIVERED"] = "DELIVERED";
    OrderStatus["CANCELLED"] = "CANCELLED";
    OrderStatus["REFUNDED"] = "REFUNDED";
})(OrderStatus || (exports.OrderStatus = OrderStatus = {}));
var ProductEventType;
(function (ProductEventType) {
    ProductEventType["PRODUCT_CREATED"] = "PRODUCT_CREATED";
    ProductEventType["PRODUCT_UPDATED"] = "PRODUCT_UPDATED";
    ProductEventType["PRODUCT_DELETED"] = "PRODUCT_DELETED";
    ProductEventType["PRODUCT_ACTIVATED"] = "PRODUCT_ACTIVATED";
    ProductEventType["PRODUCT_DEACTIVATED"] = "PRODUCT_DEACTIVATED";
    ProductEventType["PRODUCT_PRICE_CHANGED"] = "PRODUCT_PRICE_CHANGED";
    ProductEventType["PRODUCT_INVENTORY_UPDATED"] = "PRODUCT_INVENTORY_UPDATED";
    ProductEventType["PRODUCT_VIEWED"] = "PRODUCT_VIEWED";
    ProductEventType["PRODUCT_PURCHASED"] = "PRODUCT_PURCHASED";
    ProductEventType["INVENTORY_RESERVED"] = "INVENTORY_RESERVED";
    ProductEventType["INVENTORY_RELEASED"] = "INVENTORY_RELEASED";
    ProductEventType["INVENTORY_RESTOCKED"] = "INVENTORY_RESTOCKED";
})(ProductEventType || (exports.ProductEventType = ProductEventType = {}));
var PaymentEventType;
(function (PaymentEventType) {
    PaymentEventType["PAYMENT_CREATED"] = "PAYMENT_CREATED";
    PaymentEventType["PAYMENT_PENDING"] = "PAYMENT_PENDING";
    PaymentEventType["PAYMENT_COMPLETED"] = "PAYMENT_COMPLETED";
    PaymentEventType["PAYMENT_FAILED"] = "PAYMENT_FAILED";
    PaymentEventType["PAYMENT_REFUNDED"] = "PAYMENT_REFUNDED";
    PaymentEventType["PAYMENT_CANCELLED"] = "PAYMENT_CANCELLED";
    PaymentEventType["PAYMENT_DISPUTED"] = "PAYMENT_DISPUTED";
    PaymentEventType["PAYMENT_DISPUTE_RESOLVED"] = "PAYMENT_DISPUTE_RESOLVED";
})(PaymentEventType || (exports.PaymentEventType = PaymentEventType = {}));
var PaymentStatus;
(function (PaymentStatus) {
    PaymentStatus["PENDING"] = "PENDING";
    PaymentStatus["COMPLETED"] = "COMPLETED";
    PaymentStatus["FAILED"] = "FAILED";
    PaymentStatus["REFUNDED"] = "REFUNDED";
    PaymentStatus["CANCELLED"] = "CANCELLED";
    PaymentStatus["DISPUTED"] = "DISPUTED";
})(PaymentStatus || (exports.PaymentStatus = PaymentStatus = {}));
var PaymentMethod;
(function (PaymentMethod) {
    PaymentMethod["CREDIT_CARD"] = "CREDIT_CARD";
    PaymentMethod["DEBIT_CARD"] = "DEBIT_CARD";
    PaymentMethod["PAYPAL"] = "PAYPAL";
    PaymentMethod["BANK_TRANSFER"] = "BANK_TRANSFER";
    PaymentMethod["CRYPTO"] = "CRYPTO";
    PaymentMethod["GIFT_CARD"] = "GIFT_CARD";
})(PaymentMethod || (exports.PaymentMethod = PaymentMethod = {}));
var NotificationEventType;
(function (NotificationEventType) {
    NotificationEventType["NOTIFICATION_REQUESTED"] = "NOTIFICATION_REQUESTED";
    NotificationEventType["NOTIFICATION_SENT"] = "NOTIFICATION_SENT";
    NotificationEventType["NOTIFICATION_FAILED"] = "NOTIFICATION_FAILED";
    NotificationEventType["NOTIFICATION_DELIVERED"] = "NOTIFICATION_DELIVERED";
    NotificationEventType["NOTIFICATION_OPENED"] = "NOTIFICATION_OPENED";
    NotificationEventType["NOTIFICATION_CLICKED"] = "NOTIFICATION_CLICKED";
    NotificationEventType["NOTIFICATION_UNSUBSCRIBED"] = "NOTIFICATION_UNSUBSCRIBED";
})(NotificationEventType || (exports.NotificationEventType = NotificationEventType = {}));
var NotificationChannel;
(function (NotificationChannel) {
    NotificationChannel["EMAIL"] = "EMAIL";
    NotificationChannel["SMS"] = "SMS";
    NotificationChannel["PUSH"] = "PUSH";
    NotificationChannel["IN_APP"] = "IN_APP";
    NotificationChannel["WEBHOOK"] = "WEBHOOK";
})(NotificationChannel || (exports.NotificationChannel = NotificationChannel = {}));
var NotificationPriority;
(function (NotificationPriority) {
    NotificationPriority["LOW"] = "LOW";
    NotificationPriority["NORMAL"] = "NORMAL";
    NotificationPriority["HIGH"] = "HIGH";
    NotificationPriority["URGENT"] = "URGENT";
})(NotificationPriority || (exports.NotificationPriority = NotificationPriority = {}));
var AnalyticsEventType;
(function (AnalyticsEventType) {
    AnalyticsEventType["PAGE_VIEW"] = "PAGE_VIEW";
    AnalyticsEventType["USER_SIGNUP"] = "USER_SIGNUP";
    AnalyticsEventType["USER_LOGIN"] = "USER_LOGIN";
    AnalyticsEventType["PRODUCT_VIEW"] = "PRODUCT_VIEW";
    AnalyticsEventType["PRODUCT_SEARCH"] = "PRODUCT_SEARCH";
    AnalyticsEventType["CART_ADD"] = "CART_ADD";
    AnalyticsEventType["CART_REMOVE"] = "CART_REMOVE";
    AnalyticsEventType["CHECKOUT_START"] = "CHECKOUT_START";
    AnalyticsEventType["CHECKOUT_COMPLETE"] = "CHECKOUT_COMPLETE";
    AnalyticsEventType["PURCHASE_COMPLETE"] = "PURCHASE_COMPLETE";
    AnalyticsEventType["CUSTOM_EVENT"] = "CUSTOM_EVENT";
})(AnalyticsEventType || (exports.AnalyticsEventType = AnalyticsEventType = {}));
//# sourceMappingURL=index.js.map