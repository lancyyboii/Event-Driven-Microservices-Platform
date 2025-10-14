import { Injectable } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { OnEvent } from '@nestjs/event-emitter';
import { OrderProcessingSaga } from '../order-processing.saga';
import { LoggerService } from '../../shared/logger/logger.service';
import { MetricsService } from '../../shared/metrics/metrics.service';

// Domain Events
export class OrderCreatedEvent {
  constructor(
    public readonly orderId: string,
    public readonly userId: string,
    public readonly orderData: any,
    public readonly correlationId?: string,
  ) {}
}

export class InventoryReservedEvent {
  constructor(
    public readonly orderId: string,
    public readonly reservationId: string,
    public readonly correlationId?: string,
  ) {}
}

export class InventoryReservationFailedEvent {
  constructor(
    public readonly orderId: string,
    public readonly error: string,
    public readonly correlationId?: string,
  ) {}
}

export class PaymentProcessedEvent {
  constructor(
    public readonly orderId: string,
    public readonly paymentIntentId: string,
    public readonly correlationId?: string,
  ) {}
}

export class PaymentFailedEvent {
  constructor(
    public readonly orderId: string,
    public readonly error: string,
    public readonly correlationId?: string,
  ) {}
}

@Injectable()
@EventsHandler(OrderCreatedEvent)
export class SagaEventHandler implements IEventHandler<OrderCreatedEvent> {
  constructor(
    private orderProcessingSaga: OrderProcessingSaga,
    private logger: LoggerService,
    private metrics: MetricsService,
  ) {}

  async handle(event: OrderCreatedEvent): Promise<void> {
    try {
      this.logger.info('Handling OrderCreatedEvent for saga', {
        orderId: event.orderId,
        correlationId: event.correlationId,
      });

      // Start order processing saga
      await this.orderProcessingSaga.startOrderProcessingSaga(
        event.orderId,
        event.orderData,
        event.correlationId,
      );

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'OrderCreated',
        status: 'success' 
      });

    } catch (error) {
      this.logger.error('Failed to handle OrderCreatedEvent', error, {
        orderId: event.orderId,
        correlationId: event.correlationId,
      });

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'OrderCreated',
        status: 'error' 
      });

      throw error;
    }
  }

  // Kafka event handlers
  @OnEvent('inventory.reserved')
  async handleInventoryReserved(payload: any): Promise<void> {
    try {
      this.logger.info('Handling inventory reserved event', {
        orderId: payload.orderId,
        reservationId: payload.reservationId,
      });

      await this.orderProcessingSaga.handleInventoryReserved(
        payload.orderId,
        payload.reservationId,
      );

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'InventoryReserved',
        status: 'success' 
      });

    } catch (error) {
      this.logger.error('Failed to handle inventory reserved event', error, {
        orderId: payload.orderId,
      });

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'InventoryReserved',
        status: 'error' 
      });
    }
  }

  @OnEvent('inventory.reservation.failed')
  async handleInventoryReservationFailed(payload: any): Promise<void> {
    try {
      this.logger.info('Handling inventory reservation failed event', {
        orderId: payload.orderId,
        error: payload.error,
      });

      await this.orderProcessingSaga.handleInventoryReservationFailed(
        payload.orderId,
        payload.error,
      );

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'InventoryReservationFailed',
        status: 'success' 
      });

    } catch (error) {
      this.logger.error('Failed to handle inventory reservation failed event', error, {
        orderId: payload.orderId,
      });

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'InventoryReservationFailed',
        status: 'error' 
      });
    }
  }

  @OnEvent('payment.processed')
  async handlePaymentProcessed(payload: any): Promise<void> {
    try {
      this.logger.info('Handling payment processed event', {
        orderId: payload.orderId,
        paymentIntentId: payload.paymentIntentId,
      });

      await this.orderProcessingSaga.handlePaymentProcessed(
        payload.orderId,
        payload.paymentIntentId,
      );

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'PaymentProcessed',
        status: 'success' 
      });

    } catch (error) {
      this.logger.error('Failed to handle payment processed event', error, {
        orderId: payload.orderId,
      });

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'PaymentProcessed',
        status: 'error' 
      });
    }
  }

  @OnEvent('payment.failed')
  async handlePaymentFailed(payload: any): Promise<void> {
    try {
      this.logger.info('Handling payment failed event', {
        orderId: payload.orderId,
        error: payload.error,
      });

      await this.orderProcessingSaga.handlePaymentFailed(
        payload.orderId,
        payload.error,
      );

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'PaymentFailed',
        status: 'success' 
      });

    } catch (error) {
      this.logger.error('Failed to handle payment failed event', error, {
        orderId: payload.orderId,
      });

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'PaymentFailed',
        status: 'error' 
      });
    }
  }

  @OnEvent('order.timeout')
  async handleOrderTimeout(payload: any): Promise<void> {
    try {
      this.logger.info('Handling order timeout event', {
        orderId: payload.orderId,
      });

      // Handle order timeout by cancelling the saga
      await this.orderProcessingSaga.handlePaymentFailed(
        payload.orderId,
        'Order processing timeout',
      );

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'OrderTimeout',
        status: 'success' 
      });

    } catch (error) {
      this.logger.error('Failed to handle order timeout event', error, {
        orderId: payload.orderId,
      });

      this.metrics.incrementCounter('saga_events_handled_total', { 
        event: 'OrderTimeout',
        status: 'error' 
      });
    }
  }
}