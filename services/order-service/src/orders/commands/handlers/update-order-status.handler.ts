import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Injectable, NotFoundException } from '@nestjs/common';
import { UpdateOrderStatusCommand } from '../update-order-status.command';
import { Order, OrderStatus } from '../../../database/entities/order.entity';
import { OrderRepository } from '../../../database/repositories/order.repository';
import { OrderEventRepository } from '../../../database/repositories/order-event.repository';
import { EventBusService } from '../../../shared/events/event-bus.service';
import { LoggerService } from '../../../shared/logger/logger.service';
import { MetricsService } from '../../../shared/metrics/metrics.service';

@Injectable()
@CommandHandler(UpdateOrderStatusCommand)
export class UpdateOrderStatusHandler implements ICommandHandler<UpdateOrderStatusCommand> {
  constructor(
    private orderRepository: OrderRepository,
    private orderEventRepository: OrderEventRepository,
    private eventBus: EventBusService,
    private logger: LoggerService,
    private metrics: MetricsService,
  ) {}

  async execute(command: UpdateOrderStatusCommand): Promise<Order> {
    const startTime = Date.now();

    try {
      this.logger.logRequest('Updating order status', {
        orderId: command.orderId,
        newStatus: command.status,
        reason: command.reason,
        correlationId: command.correlationId,
      });

      // Find existing order
      const order = await this.orderRepository.findById(command.orderId);
      if (!order) {
        throw new NotFoundException(`Order with ID ${command.orderId} not found`);
      }

      // Validate status transition
      this.validateStatusTransition(order.status, command.status);

      // Get current version for event sourcing
      const currentVersion = await this.orderEventRepository.getLatestVersion(command.orderId);

      // Update order status
      const updatedOrder = await this.orderRepository.updateStatus(command.orderId, command.status);

      // Set additional fields based on status
      const updateData: Partial<Order> = {};
      const now = new Date();

      switch (command.status) {
        case OrderStatus.SHIPPED:
          updateData.shippedAt = now;
          break;
        case OrderStatus.DELIVERED:
          updateData.deliveredAt = now;
          break;
        case OrderStatus.CANCELLED:
          updateData.cancelledAt = now;
          updateData.cancellationReason = command.reason;
          break;
      }

      if (Object.keys(updateData).length > 0) {
        await this.orderRepository.update(command.orderId, updateData);
      }

      // Create and save order status updated event
      const orderStatusUpdatedEvent = await this.orderEventRepository.create({
        aggregateId: command.orderId,
        eventType: 'OrderStatusUpdated',
        version: currentVersion + 1,
        eventData: {
          orderId: command.orderId,
          previousStatus: order.status,
          newStatus: command.status,
          reason: command.reason,
          updatedAt: now,
          ...updateData,
        },
        correlationId: command.correlationId,
        userId: command.userId,
        metadata: command.metadata,
      });

      // Publish domain event
      await this.eventBus.publishEvent({
        aggregateId: command.orderId,
        eventType: 'OrderStatusUpdated',
        eventData: orderStatusUpdatedEvent.eventData,
        version: currentVersion + 1,
        timestamp: now,
        correlationId: command.correlationId,
      });

      // Update metrics
      this.metrics.setOrderStatusGauge(command.status, 1);
      this.metrics.recordCommandExecutionTime('UpdateOrderStatus', Date.now() - startTime);

      this.logger.logEvent('Order status updated successfully', {
        orderId: command.orderId,
        previousStatus: order.status,
        newStatus: command.status,
        correlationId: command.correlationId,
      });

      return updatedOrder!;

    } catch (error) {
      this.logger.error('Failed to update order status', error.stack, 'UpdateOrderStatusHandler', {
        orderId: command.orderId,
        status: command.status,
        correlationId: command.correlationId,
      });
      throw error;
    }
  }

  private validateStatusTransition(currentStatus: OrderStatus, newStatus: OrderStatus): void {
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
      [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
      [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
      [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
      [OrderStatus.CANCELLED]: [],
      [OrderStatus.REFUNDED]: [],
    };

    const allowedTransitions = validTransitions[currentStatus] || [];
    
    if (!allowedTransitions.includes(newStatus)) {
      throw new Error(
        `Invalid status transition from ${currentStatus} to ${newStatus}. ` +
        `Allowed transitions: ${allowedTransitions.join(', ')}`
      );
    }
  }
}