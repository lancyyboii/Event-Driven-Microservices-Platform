import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Injectable } from '@nestjs/common';
import { CreateOrderCommand } from '../create-order.command';
import { Order, OrderStatus, PaymentStatus } from '../../../database/entities/order.entity';
import { OrderItem } from '../../../database/entities/order-item.entity';
import { OrderRepository } from '../../../database/repositories/order.repository';
import { OrderItemRepository } from '../../../database/repositories/order-item.repository';
import { OrderEventRepository } from '../../../database/repositories/order-event.repository';
import { EventBusService } from '../../../shared/events/event-bus.service';
import { LoggerService } from '../../../shared/logger/logger.service';
import { MetricsService } from '../../../shared/metrics/metrics.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
@CommandHandler(CreateOrderCommand)
export class CreateOrderHandler implements ICommandHandler<CreateOrderCommand> {
  constructor(
    private orderRepository: OrderRepository,
    private orderItemRepository: OrderItemRepository,
    private orderEventRepository: OrderEventRepository,
    private eventBus: EventBusService,
    private logger: LoggerService,
    private metrics: MetricsService,
  ) {}

  async execute(command: CreateOrderCommand): Promise<Order> {
    const startTime = Date.now();
    const orderId = uuidv4();
    const orderNumber = await this.generateOrderNumber();

    try {
      this.logger.logRequest('Creating order', {
        userId: command.userId,
        itemCount: command.items.length,
        correlationId: command.correlationId,
      });

      // Calculate totals
      const { totalAmount, discountAmount, taxAmount } = this.calculateOrderTotals(command.items);

      // Create order entity
      const orderData: Partial<Order> = {
        id: orderId,
        orderNumber,
        userId: command.userId,
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount,
        discountAmount,
        taxAmount,
        shippingAmount: 0, // Will be calculated by shipping service
        couponCode: command.couponCode,
        notes: command.notes,
        shippingAddress: command.shippingAddress,
        billingAddress: command.billingAddress,
        paymentMethod: command.paymentMethod,
        version: 1,
      };

      // Create order items
      const orderItemsData: Partial<OrderItem>[] = command.items.map(item => ({
        orderId,
        productId: item.productId,
        productName: item.productName,
        productSku: item.productSku,
        productDescription: item.productDescription,
        productImageUrl: item.productImageUrl,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountAmount: item.discountAmount || 0,
        taxAmount: item.taxAmount || 0,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        productVariant: item.productVariant,
      }));

      // Save order and items in transaction
      const order = await this.orderRepository.create(orderData);
      const orderItems = await this.orderItemRepository.createMany(orderItemsData);
      order.items = orderItems;

      // Create and save order created event
      const orderCreatedEvent = await this.orderEventRepository.create({
        aggregateId: orderId,
        eventType: 'OrderCreated',
        version: 1,
        eventData: {
          orderId,
          orderNumber,
          userId: command.userId,
          items: command.items,
          shippingAddress: command.shippingAddress,
          billingAddress: command.billingAddress,
          totalAmount,
          discountAmount,
          taxAmount,
          paymentMethod: command.paymentMethod,
          couponCode: command.couponCode,
          notes: command.notes,
        },
        correlationId: command.correlationId,
        userId: command.userId,
        metadata: command.metadata,
      });

      // Publish domain event
      await this.eventBus.publishEvent({
        aggregateId: orderId,
        eventType: 'OrderCreated',
        eventData: orderCreatedEvent.eventData,
        version: 1,
        timestamp: new Date(),
        correlationId: command.correlationId,
      });

      // Update metrics
      this.metrics.incrementOrdersTotal();
      this.metrics.recordOrderProcessingTime(Date.now() - startTime);

      this.logger.logEvent('Order created successfully', {
        orderId,
        orderNumber,
        userId: command.userId,
        totalAmount,
        correlationId: command.correlationId,
      });

      return order;

    } catch (error) {
      this.metrics.incrementOrdersTotal('failed');
      this.logger.error('Failed to create order', error.stack, 'CreateOrderHandler', {
        userId: command.userId,
        correlationId: command.correlationId,
      });
      throw error;
    }
  }

  private calculateOrderTotals(items: any[]): {
    totalAmount: number;
    discountAmount: number;
    taxAmount: number;
  } {
    let totalAmount = 0;
    let discountAmount = 0;
    let taxAmount = 0;

    for (const item of items) {
      const itemSubtotal = item.quantity * item.unitPrice;
      totalAmount += itemSubtotal;
      discountAmount += item.discountAmount || 0;
      taxAmount += item.taxAmount || 0;
    }

    return {
      totalAmount,
      discountAmount,
      taxAmount,
    };
  }

  private async generateOrderNumber(): Promise<string> {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `ORD-${timestamp}-${random}`;
  }
}