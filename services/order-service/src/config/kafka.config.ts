import { registerAs } from '@nestjs/config';
import { KafkaOptions, Transport } from '@nestjs/microservices';

export const kafkaConfig = registerAs('kafka', (): KafkaOptions => ({
  transport: Transport.KAFKA,
  options: {
    client: {
      clientId: process.env.KAFKA_CLIENT_ID || 'order-service',
      brokers: process.env.KAFKA_BROKERS?.split(',') || ['localhost:9092'],
      
      // Connection Configuration
      connectionTimeout: parseInt(process.env.KAFKA_CONNECTION_TIMEOUT, 10) || 3000,
      requestTimeout: parseInt(process.env.KAFKA_REQUEST_TIMEOUT, 10) || 30000,
      retry: {
        initialRetryTime: parseInt(process.env.KAFKA_INITIAL_RETRY_TIME, 10) || 100,
        retries: parseInt(process.env.KAFKA_RETRIES, 10) || 8,
        maxRetryTime: parseInt(process.env.KAFKA_MAX_RETRY_TIME, 10) || 30000,
        factor: parseFloat(process.env.KAFKA_RETRY_FACTOR) || 0.2,
        multiplier: parseFloat(process.env.KAFKA_RETRY_MULTIPLIER) || 2,
        restartOnFailure: async () => true,
      },

      // SSL Configuration
      ssl: process.env.KAFKA_SSL === 'true' ? {
        rejectUnauthorized: process.env.KAFKA_SSL_REJECT_UNAUTHORIZED !== 'false',
        ca: process.env.KAFKA_SSL_CA,
        cert: process.env.KAFKA_SSL_CERT,
        key: process.env.KAFKA_SSL_KEY,
      } : false,

      // SASL Authentication
      sasl: process.env.KAFKA_SASL_MECHANISM ? {
        mechanism: process.env.KAFKA_SASL_MECHANISM as any,
        username: process.env.KAFKA_SASL_USERNAME,
        password: process.env.KAFKA_SASL_PASSWORD,
      } : undefined,

      // Logging
      logLevel: parseInt(process.env.KAFKA_LOG_LEVEL, 10) || 2, // INFO
    },

    // Consumer Configuration
    consumer: {
      groupId: process.env.KAFKA_CONSUMER_GROUP_ID || 'order-service-group',
      allowAutoTopicCreation: process.env.KAFKA_ALLOW_AUTO_TOPIC_CREATION === 'true',
      sessionTimeout: parseInt(process.env.KAFKA_SESSION_TIMEOUT, 10) || 30000,
      rebalanceTimeout: parseInt(process.env.KAFKA_REBALANCE_TIMEOUT, 10) || 60000,
      heartbeatInterval: parseInt(process.env.KAFKA_HEARTBEAT_INTERVAL, 10) || 3000,
      metadataMaxAge: parseInt(process.env.KAFKA_METADATA_MAX_AGE, 10) || 300000,
      maxBytesPerPartition: parseInt(process.env.KAFKA_MAX_BYTES_PER_PARTITION, 10) || 1048576,
      minBytes: parseInt(process.env.KAFKA_MIN_BYTES, 10) || 1,
      maxBytes: parseInt(process.env.KAFKA_MAX_BYTES, 10) || 10485760,
      maxWaitTimeInMs: parseInt(process.env.KAFKA_MAX_WAIT_TIME, 10) || 5000,
      retry: {
        initialRetryTime: parseInt(process.env.KAFKA_CONSUMER_INITIAL_RETRY_TIME, 10) || 100,
        retries: parseInt(process.env.KAFKA_CONSUMER_RETRIES, 10) || 10,
        maxRetryTime: parseInt(process.env.KAFKA_CONSUMER_MAX_RETRY_TIME, 10) || 30000,
        factor: parseFloat(process.env.KAFKA_CONSUMER_RETRY_FACTOR) || 0.2,
        multiplier: parseFloat(process.env.KAFKA_CONSUMER_RETRY_MULTIPLIER) || 2,
        restartOnFailure: async () => true,
      },
    },

    // Producer Configuration
    producer: {
      allowAutoTopicCreation: process.env.KAFKA_ALLOW_AUTO_TOPIC_CREATION === 'true',
      transactionTimeout: parseInt(process.env.KAFKA_TRANSACTION_TIMEOUT, 10) || 30000,
      idempotent: process.env.KAFKA_IDEMPOTENT === 'true',
      maxInFlightRequests: parseInt(process.env.KAFKA_MAX_IN_FLIGHT_REQUESTS, 10) || 5,
      retry: {
        initialRetryTime: parseInt(process.env.KAFKA_PRODUCER_INITIAL_RETRY_TIME, 10) || 100,
        retries: parseInt(process.env.KAFKA_PRODUCER_RETRIES, 10) || 5,
        maxRetryTime: parseInt(process.env.KAFKA_PRODUCER_MAX_RETRY_TIME, 10) || 30000,
        factor: parseFloat(process.env.KAFKA_PRODUCER_RETRY_FACTOR) || 0.2,
        multiplier: parseFloat(process.env.KAFKA_PRODUCER_RETRY_MULTIPLIER) || 2,
        restartOnFailure: async () => true,
      },
    },

    // Subscribe Configuration
    subscribe: {
      fromBeginning: process.env.KAFKA_FROM_BEGINNING === 'true',
    },

    // Run Configuration
    run: {
      autoCommit: process.env.KAFKA_AUTO_COMMIT !== 'false',
      autoCommitInterval: parseInt(process.env.KAFKA_AUTO_COMMIT_INTERVAL, 10) || 5000,
      autoCommitThreshold: parseInt(process.env.KAFKA_AUTO_COMMIT_THRESHOLD, 10) || 100,
      eachBatchAutoResolve: process.env.KAFKA_EACH_BATCH_AUTO_RESOLVE !== 'false',
      partitionsConsumedConcurrently: parseInt(process.env.KAFKA_PARTITIONS_CONSUMED_CONCURRENTLY, 10) || 1,
    },
  },
}));

// Topic Configuration
export const kafkaTopics = {
  // Order Events
  orderCreated: process.env.KAFKA_TOPIC_ORDER_CREATED || 'order.created',
  orderUpdated: process.env.KAFKA_TOPIC_ORDER_UPDATED || 'order.updated',
  orderStatusUpdated: process.env.KAFKA_TOPIC_ORDER_STATUS_UPDATED || 'order.status.updated',
  orderCancelled: process.env.KAFKA_TOPIC_ORDER_CANCELLED || 'order.cancelled',
  orderCompleted: process.env.KAFKA_TOPIC_ORDER_COMPLETED || 'order.completed',

  // Inventory Events
  inventoryReserved: process.env.KAFKA_TOPIC_INVENTORY_RESERVED || 'inventory.reserved',
  inventoryReservationFailed: process.env.KAFKA_TOPIC_INVENTORY_RESERVATION_FAILED || 'inventory.reservation.failed',
  inventoryReleased: process.env.KAFKA_TOPIC_INVENTORY_RELEASED || 'inventory.released',

  // Payment Events
  paymentProcessed: process.env.KAFKA_TOPIC_PAYMENT_PROCESSED || 'payment.processed',
  paymentFailed: process.env.KAFKA_TOPIC_PAYMENT_FAILED || 'payment.failed',
  paymentRefunded: process.env.KAFKA_TOPIC_PAYMENT_REFUNDED || 'payment.refunded',

  // Notification Events
  notificationSent: process.env.KAFKA_TOPIC_NOTIFICATION_SENT || 'notification.sent',
  emailSent: process.env.KAFKA_TOPIC_EMAIL_SENT || 'email.sent',
  smsSent: process.env.KAFKA_TOPIC_SMS_SENT || 'sms.sent',

  // Saga Events
  sagaStarted: process.env.KAFKA_TOPIC_SAGA_STARTED || 'saga.started',
  sagaCompleted: process.env.KAFKA_TOPIC_SAGA_COMPLETED || 'saga.completed',
  sagaFailed: process.env.KAFKA_TOPIC_SAGA_FAILED || 'saga.failed',
  sagaCompensated: process.env.KAFKA_TOPIC_SAGA_COMPENSATED || 'saga.compensated',

  // Dead Letter Queue
  deadLetterQueue: process.env.KAFKA_TOPIC_DLQ || 'order-service.dlq',
};