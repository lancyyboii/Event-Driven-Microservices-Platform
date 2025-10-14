import { Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CreateOrderCommand, CreateOrderItem, Address } from '../commands/create-order.command';
import { UpdateOrderStatusCommand } from '../commands/update-order-status.command';
import { GetOrderQuery, GetOrderByNumberQuery, GetUserOrdersQuery } from '../queries/get-order.query';
import { Order, OrderStatus } from '../../database/entities/order.entity';
import { OrderRepository, PaginatedResult } from '../../database/repositories/order.repository';
import { LoggerService } from '../../shared/logger/logger.service';

@Injectable()
export class OrderService {
  constructor(
    private commandBus: CommandBus,
    private queryBus: QueryBus,
    private orderRepository: OrderRepository,
    private logger: LoggerService,
  ) {}

  async createOrder(
    userId: string,
    items: CreateOrderItem[],
    shippingAddress: Address,
    billingAddress: Address,
    paymentMethod?: string,
    couponCode?: string,
    notes?: string,
    correlationId?: string,
    metadata?: any,
  ): Promise<Order> {
    const command = new CreateOrderCommand(
      userId,
      items,
      shippingAddress,
      billingAddress,
      paymentMethod,
      couponCode,
      notes,
      correlationId,
      metadata,
    );

    return this.commandBus.execute(command);
  }

  async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    reason?: string,
    userId?: string,
    correlationId?: string,
    metadata?: any,
  ): Promise<Order> {
    const command = new UpdateOrderStatusCommand(
      orderId,
      status,
      reason,
      userId,
      correlationId,
      metadata,
    );

    return this.commandBus.execute(command);
  }

  async getOrder(orderId: string, userId?: string): Promise<Order> {
    const query = new GetOrderQuery(orderId, userId);
    return this.queryBus.execute(query);
  }

  async getOrderByNumber(orderNumber: string, userId?: string): Promise<Order> {
    const query = new GetOrderByNumberQuery(orderNumber, userId);
    return this.queryBus.execute(query);
  }

  async getUserOrders(
    userId: string,
    page: number = 1,
    limit: number = 10,
    sortBy?: string,
    sortOrder?: 'ASC' | 'DESC',
  ): Promise<PaginatedResult<Order>> {
    const query = new GetUserOrdersQuery(userId, page, limit, sortBy, sortOrder);
    return this.queryBus.execute(query);
  }

  async confirmOrder(orderId: string, correlationId?: string): Promise<Order> {
    return this.updateOrderStatus(
      orderId,
      OrderStatus.CONFIRMED,
      'Order confirmed by system',
      undefined,
      correlationId,
    );
  }

  async processOrder(orderId: string, correlationId?: string): Promise<Order> {
    return this.updateOrderStatus(
      orderId,
      OrderStatus.PROCESSING,
      'Order processing started',
      undefined,
      correlationId,
    );
  }

  async shipOrder(
    orderId: string,
    trackingNumber?: string,
    carrier?: string,
    correlationId?: string,
  ): Promise<Order> {
    // Update tracking information if provided
    if (trackingNumber || carrier) {
      await this.orderRepository.update(orderId, {
        trackingNumber,
        carrier,
      });
    }

    return this.updateOrderStatus(
      orderId,
      OrderStatus.SHIPPED,
      'Order shipped',
      undefined,
      correlationId,
    );
  }

  async deliverOrder(orderId: string, correlationId?: string): Promise<Order> {
    return this.updateOrderStatus(
      orderId,
      OrderStatus.DELIVERED,
      'Order delivered',
      undefined,
      correlationId,
    );
  }

  async cancelOrder(
    orderId: string,
    reason: string,
    userId?: string,
    correlationId?: string,
  ): Promise<Order> {
    return this.updateOrderStatus(
      orderId,
      OrderStatus.CANCELLED,
      reason,
      userId,
      correlationId,
    );
  }

  async refundOrder(
    orderId: string,
    reason: string,
    userId?: string,
    correlationId?: string,
  ): Promise<Order> {
    return this.updateOrderStatus(
      orderId,
      OrderStatus.REFUNDED,
      reason,
      userId,
      correlationId,
    );
  }

  // Business logic methods
  async canCancelOrder(orderId: string): Promise<boolean> {
    const order = await this.orderRepository.findById(orderId);
    return order?.canBeCancelled || false;
  }

  async isOrderCompleted(orderId: string): Promise<boolean> {
    const order = await this.orderRepository.findById(orderId);
    return order?.isCompleted || false;
  }

  async getOrderStatistics(userId?: string) {
    return this.orderRepository.getOrderStatistics(userId);
  }

  async findOrdersByDateRange(startDate: Date, endDate: Date): Promise<Order[]> {
    return this.orderRepository.findOrdersByDateRange(startDate, endDate);
  }

  async findPendingOrders(): Promise<Order[]> {
    return this.orderRepository.findPendingOrders();
  }

  async findOrdersForPaymentProcessing(): Promise<Order[]> {
    return this.orderRepository.findOrdersForPaymentProcessing();
  }

  async findOrdersReadyForShipping(): Promise<Order[]> {
    return this.orderRepository.findOrdersReadyForShipping();
  }

  // Validation methods
  private validateOrderItems(items: CreateOrderItem[]): void {
    if (!items || items.length === 0) {
      throw new Error('Order must contain at least one item');
    }

    for (const item of items) {
      if (!item.productId) {
        throw new Error('Product ID is required for all items');
      }
      if (!item.productName) {
        throw new Error('Product name is required for all items');
      }
      if (item.quantity <= 0) {
        throw new Error('Quantity must be greater than 0');
      }
      if (item.unitPrice < 0) {
        throw new Error('Unit price cannot be negative');
      }
    }
  }

  private validateAddress(address: Address, type: string): void {
    if (!address) {
      throw new Error(`${type} address is required`);
    }

    const requiredFields = ['street', 'city', 'state', 'zipCode', 'country'];
    for (const field of requiredFields) {
      if (!address[field as keyof Address]) {
        throw new Error(`${field} is required in ${type} address`);
      }
    }
  }
}