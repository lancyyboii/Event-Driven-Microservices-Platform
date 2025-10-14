import { Injectable } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { OrderSagaRepository } from '../database/repositories/order-saga.repository';
import { OrderRepository } from '../database/repositories/order.repository';
import { EventBusService } from '../shared/events/event-bus.service';
import { LoggerService } from '../shared/logger/logger.service';
import { MetricsService } from '../shared/metrics/metrics.service';
import { TracingService } from '../shared/tracing/tracing.service';
import { OrderSaga, SagaStatus, SagaStepStatus } from '../database/entities/order-saga.entity';
import { Order, OrderStatus, PaymentStatus } from '../database/entities/order.entity';

export interface OrderProcessingSagaData {
  orderId: string;
  userId: string;
  totalAmount: number;
  paymentMethod?: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
  }>;
  shippingAddress: any;
  billingAddress: any;
}

export interface SagaStepResult {
  success: boolean;
  data?: any;
  error?: string;
  compensationData?: any;
}

@Injectable()
export class OrderProcessingSaga {
  constructor(
    private eventBus: EventBus,
    private orderSagaRepository: OrderSagaRepository,
    private orderRepository: OrderRepository,
    private eventBusService: EventBusService,
    private logger: LoggerService,
    private metrics: MetricsService,
    private tracing: TracingService,
  ) {}

  async startOrderProcessingSaga(
    orderId: string,
    sagaData: OrderProcessingSagaData,
    correlationId?: string,
  ): Promise<OrderSaga> {
    const span = this.tracing.startSpan('saga.startOrderProcessing');
    const timer = this.metrics.startTimer('saga_execution_duration', { sagaType: 'order_processing' });

    try {
      // Create saga instance
      const saga = await this.orderSagaRepository.create({
        orderId,
        sagaType: 'order_processing',
        status: SagaStatus.STARTED,
        sagaData,
        correlationId,
        steps: [
          { name: 'validate_order', status: SagaStepStatus.PENDING },
          { name: 'reserve_inventory', status: SagaStepStatus.PENDING },
          { name: 'process_payment', status: SagaStepStatus.PENDING },
          { name: 'confirm_order', status: SagaStepStatus.PENDING },
          { name: 'send_confirmation', status: SagaStepStatus.PENDING },
        ],
      });

      this.logger.info('Order processing saga started', {
        sagaId: saga.id,
        orderId,
        correlationId,
      });

      this.metrics.incrementCounter('saga_started_total', { sagaType: 'order_processing' });

      // Start the saga execution
      await this.executeSaga(saga);

      return saga;
    } catch (error) {
      this.logger.error('Failed to start order processing saga', error, { orderId });
      this.metrics.incrementCounter('saga_failed_total', { sagaType: 'order_processing', step: 'start' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  private async executeSaga(saga: OrderSaga): Promise<void> {
    const span = this.tracing.startSpan('saga.executeSaga');

    try {
      for (const step of saga.steps) {
        if (step.status === SagaStepStatus.PENDING) {
          const result = await this.executeStep(saga, step.name);
          
          if (result.success) {
            await this.orderSagaRepository.updateStepStatus(
              saga.id,
              step.name,
              SagaStepStatus.COMPLETED,
              result.data,
            );
            
            this.logger.info('Saga step completed', {
              sagaId: saga.id,
              step: step.name,
            });
          } else {
            await this.orderSagaRepository.updateStepStatus(
              saga.id,
              step.name,
              SagaStepStatus.FAILED,
              undefined,
              result.error,
            );
            
            this.logger.error('Saga step failed', new Error(result.error), {
              sagaId: saga.id,
              step: step.name,
            });

            // Start compensation
            await this.compensateSaga(saga, step.name);
            return;
          }
        }
      }

      // All steps completed successfully
      await this.orderSagaRepository.updateStatus(saga.id, SagaStatus.COMPLETED);
      this.metrics.incrementCounter('saga_completed_total', { sagaType: 'order_processing' });
      
      this.logger.info('Order processing saga completed', {
        sagaId: saga.id,
        orderId: saga.orderId,
      });

    } catch (error) {
      await this.orderSagaRepository.setError(saga.id, error.message, error.stack);
      await this.orderSagaRepository.updateStatus(saga.id, SagaStatus.FAILED);
      
      this.logger.error('Saga execution failed', error, { sagaId: saga.id });
      this.metrics.incrementCounter('saga_failed_total', { sagaType: 'order_processing', step: 'execution' });
      
      throw error;
    } finally {
      span.finish();
    }
  }

  private async executeStep(saga: OrderSaga, stepName: string): Promise<SagaStepResult> {
    const span = this.tracing.startSpan(`saga.step.${stepName}`);
    const timer = this.metrics.startTimer('saga_step_duration', { step: stepName });

    try {
      switch (stepName) {
        case 'validate_order':
          return await this.validateOrder(saga);
        case 'reserve_inventory':
          return await this.reserveInventory(saga);
        case 'process_payment':
          return await this.processPayment(saga);
        case 'confirm_order':
          return await this.confirmOrder(saga);
        case 'send_confirmation':
          return await this.sendConfirmation(saga);
        default:
          throw new Error(`Unknown saga step: ${stepName}`);
      }
    } catch (error) {
      this.logger.error(`Saga step ${stepName} failed`, error, { sagaId: saga.id });
      return { success: false, error: error.message };
    } finally {
      timer();
      span.finish();
    }
  }

  private async validateOrder(saga: OrderSaga): Promise<SagaStepResult> {
    try {
      const order = await this.orderRepository.findById(saga.orderId);
      
      if (!order) {
        return { success: false, error: 'Order not found' };
      }

      if (order.status !== OrderStatus.PENDING) {
        return { success: false, error: 'Order is not in pending status' };
      }

      // Validate order data
      const sagaData = saga.sagaData as OrderProcessingSagaData;
      if (!sagaData.items || sagaData.items.length === 0) {
        return { success: false, error: 'Order has no items' };
      }

      if (sagaData.totalAmount <= 0) {
        return { success: false, error: 'Invalid order total amount' };
      }

      return { success: true, data: { validated: true } };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async reserveInventory(saga: OrderSaga): Promise<SagaStepResult> {
    try {
      const sagaData = saga.sagaData as OrderProcessingSagaData;
      
      // Publish inventory reservation event
      await this.eventBusService.publishToKafka('inventory.reserve', {
        orderId: saga.orderId,
        items: sagaData.items,
        correlationId: saga.correlationId,
      });

      // In a real implementation, we would wait for a response event
      // For now, we'll simulate success
      const reservationId = `res_${Date.now()}`;
      
      return { 
        success: true, 
        data: { reservationId },
        compensationData: { reservationId }
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async processPayment(saga: OrderSaga): Promise<SagaStepResult> {
    try {
      const sagaData = saga.sagaData as OrderProcessingSagaData;
      
      // Update order payment status to processing
      await this.orderRepository.updatePaymentStatus(saga.orderId, PaymentStatus.PROCESSING);

      // Publish payment processing event
      await this.eventBusService.publishToKafka('payment.process', {
        orderId: saga.orderId,
        userId: sagaData.userId,
        amount: sagaData.totalAmount,
        paymentMethod: sagaData.paymentMethod,
        billingAddress: sagaData.billingAddress,
        correlationId: saga.correlationId,
      });

      // In a real implementation, we would wait for a response event
      // For now, we'll simulate success
      const paymentIntentId = `pi_${Date.now()}`;
      
      await this.orderRepository.update(saga.orderId, {
        paymentIntentId,
      });

      await this.orderRepository.updatePaymentStatus(saga.orderId, PaymentStatus.PAID);

      return { 
        success: true, 
        data: { paymentIntentId },
        compensationData: { paymentIntentId }
      };
    } catch (error) {
      await this.orderRepository.updatePaymentStatus(saga.orderId, PaymentStatus.FAILED);
      return { success: false, error: error.message };
    }
  }

  private async confirmOrder(saga: OrderSaga): Promise<SagaStepResult> {
    try {
      // Update order status to confirmed
      await this.orderRepository.updateStatus(saga.orderId, OrderStatus.CONFIRMED);

      // Publish order confirmed event
      await this.eventBusService.publishToKafka('order.confirmed', {
        orderId: saga.orderId,
        correlationId: saga.correlationId,
      });

      return { success: true, data: { confirmed: true } };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async sendConfirmation(saga: OrderSaga): Promise<SagaStepResult> {
    try {
      const sagaData = saga.sagaData as OrderProcessingSagaData;
      
      // Publish notification event
      await this.eventBusService.publishToKafka('notification.send', {
        type: 'order_confirmation',
        userId: sagaData.userId,
        orderId: saga.orderId,
        data: {
          orderNumber: (await this.orderRepository.findById(saga.orderId))?.orderNumber,
          totalAmount: sagaData.totalAmount,
        },
        correlationId: saga.correlationId,
      });

      return { success: true, data: { notificationSent: true } };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async compensateSaga(saga: OrderSaga, failedStep: string): Promise<void> {
    const span = this.tracing.startSpan('saga.compensate');

    try {
      await this.orderSagaRepository.updateStatus(saga.id, SagaStatus.COMPENSATING);
      
      this.logger.info('Starting saga compensation', {
        sagaId: saga.id,
        failedStep,
      });

      // Compensate completed steps in reverse order
      const completedSteps = saga.steps
        .filter(step => step.status === SagaStepStatus.COMPLETED)
        .reverse();

      for (const step of completedSteps) {
        try {
          await this.compensateStep(saga, step.name, step.data);
          await this.orderSagaRepository.updateStepStatus(
            saga.id,
            step.name,
            SagaStepStatus.COMPENSATED,
          );
        } catch (error) {
          this.logger.error('Compensation step failed', error, {
            sagaId: saga.id,
            step: step.name,
          });
          
          await this.orderSagaRepository.updateStepStatus(
            saga.id,
            step.name,
            SagaStepStatus.COMPENSATION_FAILED,
            undefined,
            error.message,
          );
        }
      }

      await this.orderSagaRepository.updateStatus(saga.id, SagaStatus.COMPENSATED);
      await this.orderRepository.updateStatus(saga.orderId, OrderStatus.CANCELLED);

      this.metrics.incrementCounter('saga_compensated_total', { sagaType: 'order_processing' });
      
      this.logger.info('Saga compensation completed', {
        sagaId: saga.id,
        orderId: saga.orderId,
      });

    } catch (error) {
      await this.orderSagaRepository.updateStatus(saga.id, SagaStatus.COMPENSATION_FAILED);
      this.logger.error('Saga compensation failed', error, { sagaId: saga.id });
      this.metrics.incrementCounter('saga_compensation_failed_total', { sagaType: 'order_processing' });
    } finally {
      span.finish();
    }
  }

  private async compensateStep(saga: OrderSaga, stepName: string, stepData: any): Promise<void> {
    switch (stepName) {
      case 'reserve_inventory':
        await this.compensateInventoryReservation(saga, stepData);
        break;
      case 'process_payment':
        await this.compensatePayment(saga, stepData);
        break;
      case 'confirm_order':
        await this.compensateOrderConfirmation(saga, stepData);
        break;
      case 'send_confirmation':
        // No compensation needed for notification
        break;
    }
  }

  private async compensateInventoryReservation(saga: OrderSaga, stepData: any): Promise<void> {
    if (stepData?.reservationId) {
      await this.eventBusService.publishToKafka('inventory.release', {
        orderId: saga.orderId,
        reservationId: stepData.reservationId,
        correlationId: saga.correlationId,
      });
    }
  }

  private async compensatePayment(saga: OrderSaga, stepData: any): Promise<void> {
    if (stepData?.paymentIntentId) {
      await this.eventBusService.publishToKafka('payment.refund', {
        orderId: saga.orderId,
        paymentIntentId: stepData.paymentIntentId,
        correlationId: saga.correlationId,
      });
      
      await this.orderRepository.updatePaymentStatus(saga.orderId, PaymentStatus.REFUNDED);
    }
  }

  private async compensateOrderConfirmation(saga: OrderSaga, stepData: any): Promise<void> {
    await this.orderRepository.updateStatus(saga.orderId, OrderStatus.CANCELLED);
    
    await this.eventBusService.publishToKafka('order.cancelled', {
      orderId: saga.orderId,
      reason: 'Saga compensation',
      correlationId: saga.correlationId,
    });
  }

  // Public methods for handling saga events
  async handleInventoryReserved(orderId: string, reservationId: string): Promise<void> {
    const saga = await this.orderSagaRepository.findByOrderId(orderId);
    if (saga && saga.status === SagaStatus.STARTED) {
      await this.orderSagaRepository.updateStepStatus(
        saga.id,
        'reserve_inventory',
        SagaStepStatus.COMPLETED,
        { reservationId },
      );
      await this.executeSaga(saga);
    }
  }

  async handleInventoryReservationFailed(orderId: string, error: string): Promise<void> {
    const saga = await this.orderSagaRepository.findByOrderId(orderId);
    if (saga && saga.status === SagaStatus.STARTED) {
      await this.orderSagaRepository.updateStepStatus(
        saga.id,
        'reserve_inventory',
        SagaStepStatus.FAILED,
        undefined,
        error,
      );
      await this.compensateSaga(saga, 'reserve_inventory');
    }
  }

  async handlePaymentProcessed(orderId: string, paymentIntentId: string): Promise<void> {
    const saga = await this.orderSagaRepository.findByOrderId(orderId);
    if (saga && saga.status === SagaStatus.STARTED) {
      await this.orderSagaRepository.updateStepStatus(
        saga.id,
        'process_payment',
        SagaStepStatus.COMPLETED,
        { paymentIntentId },
      );
      await this.executeSaga(saga);
    }
  }

  async handlePaymentFailed(orderId: string, error: string): Promise<void> {
    const saga = await this.orderSagaRepository.findByOrderId(orderId);
    if (saga && saga.status === SagaStatus.STARTED) {
      await this.orderSagaRepository.updateStepStatus(
        saga.id,
        'process_payment',
        SagaStepStatus.FAILED,
        undefined,
        error,
      );
      await this.compensateSaga(saga, 'process_payment');
    }
  }
}