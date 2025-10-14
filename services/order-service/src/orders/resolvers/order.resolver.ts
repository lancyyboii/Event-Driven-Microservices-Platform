import { Resolver, Query, Mutation, Args, ID, Context, ResolveField, Parent } from '@nestjs/graphql';
import { UseGuards, UseInterceptors } from '@nestjs/common';
import { OrderService } from '../services/order.service';
import { OrderItemRepository } from '../../database/repositories/order-item.repository';
import { LoggerService } from '../../shared/logger/logger.service';
import { MetricsService } from '../../shared/metrics/metrics.service';
import { TracingService } from '../../shared/tracing/tracing.service';
import {
  OrderDto,
  PaginatedOrdersDto,
  OrderStatisticsDto,
  CreateOrderInput,
  UpdateOrderStatusInput,
  OrderFiltersInput,
} from '../dto/order.dto';
import { Order } from '../../database/entities/order.entity';
import { OrderItem } from '../../database/entities/order-item.entity';

@Resolver(() => OrderDto)
export class OrderResolver {
  constructor(
    private orderService: OrderService,
    private orderItemRepository: OrderItemRepository,
    private logger: LoggerService,
    private metrics: MetricsService,
    private tracing: TracingService,
  ) {}

  @Query(() => OrderDto, { name: 'order' })
  async getOrder(
    @Args('id', { type: () => ID }) id: string,
    @Context() context: any,
  ): Promise<Order> {
    const span = this.tracing.startSpan('order.getOrder');
    const timer = this.metrics.startTimer('order_query_duration', { operation: 'getOrder' });

    try {
      const userId = context.user?.id;
      const order = await this.orderService.getOrder(id, userId);
      
      this.logger.info('Order retrieved', { orderId: id, userId });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getOrder', status: 'success' });
      
      return order;
    } catch (error) {
      this.logger.error('Failed to get order', error, { orderId: id });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getOrder', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => OrderDto, { name: 'orderByNumber' })
  async getOrderByNumber(
    @Args('orderNumber') orderNumber: string,
    @Context() context: any,
  ): Promise<Order> {
    const span = this.tracing.startSpan('order.getOrderByNumber');
    const timer = this.metrics.startTimer('order_query_duration', { operation: 'getOrderByNumber' });

    try {
      const userId = context.user?.id;
      const order = await this.orderService.getOrderByNumber(orderNumber, userId);
      
      this.logger.info('Order retrieved by number', { orderNumber, userId });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getOrderByNumber', status: 'success' });
      
      return order;
    } catch (error) {
      this.logger.error('Failed to get order by number', error, { orderNumber });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getOrderByNumber', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => PaginatedOrdersDto, { name: 'userOrders' })
  async getUserOrders(
    @Args('userId', { type: () => ID, nullable: true }) userId?: string,
    @Args('page', { type: () => Number, defaultValue: 1 }) page: number = 1,
    @Args('limit', { type: () => Number, defaultValue: 10 }) limit: number = 10,
    @Args('sortBy', { nullable: true }) sortBy?: string,
    @Args('sortOrder', { nullable: true }) sortOrder?: 'ASC' | 'DESC',
    @Args('filters', { nullable: true }) filters?: OrderFiltersInput,
    @Context() context: any,
  ): Promise<any> {
    const span = this.tracing.startSpan('order.getUserOrders');
    const timer = this.metrics.startTimer('order_query_duration', { operation: 'getUserOrders' });

    try {
      // Use context user ID if not provided (for user's own orders)
      const targetUserId = userId || context.user?.id;
      
      if (!targetUserId) {
        throw new Error('User ID is required');
      }

      const result = await this.orderService.getUserOrders(
        targetUserId,
        page,
        limit,
        sortBy,
        sortOrder,
      );
      
      this.logger.info('User orders retrieved', { 
        userId: targetUserId, 
        page, 
        limit, 
        total: result.total 
      });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getUserOrders', status: 'success' });
      
      return result;
    } catch (error) {
      this.logger.error('Failed to get user orders', error, { userId });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getUserOrders', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => OrderStatisticsDto, { name: 'orderStatistics' })
  async getOrderStatistics(
    @Args('userId', { type: () => ID, nullable: true }) userId?: string,
    @Context() context: any,
  ): Promise<any> {
    const span = this.tracing.startSpan('order.getOrderStatistics');
    const timer = this.metrics.startTimer('order_query_duration', { operation: 'getOrderStatistics' });

    try {
      const targetUserId = userId || context.user?.id;
      const statistics = await this.orderService.getOrderStatistics(targetUserId);
      
      this.logger.info('Order statistics retrieved', { userId: targetUserId });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getOrderStatistics', status: 'success' });
      
      return statistics;
    } catch (error) {
      this.logger.error('Failed to get order statistics', error, { userId });
      this.metrics.incrementCounter('order_queries_total', { operation: 'getOrderStatistics', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Mutation(() => OrderDto, { name: 'createOrder' })
  async createOrder(
    @Args('input') input: CreateOrderInput,
    @Context() context: any,
  ): Promise<Order> {
    const span = this.tracing.startSpan('order.createOrder');
    const timer = this.metrics.startTimer('order_mutation_duration', { operation: 'createOrder' });

    try {
      const userId = context.user?.id;
      if (!userId) {
        throw new Error('User authentication required');
      }

      const order = await this.orderService.createOrder(
        userId,
        input.items,
        input.shippingAddress,
        input.billingAddress,
        input.paymentMethod,
        input.couponCode,
        input.notes,
        context.correlationId,
      );
      
      this.logger.info('Order created', { 
        orderId: order.id, 
        userId, 
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount 
      });
      this.metrics.incrementCounter('order_mutations_total', { operation: 'createOrder', status: 'success' });
      this.metrics.recordOrderProcessingTime(Date.now() - new Date(order.createdAt).getTime());
      
      return order;
    } catch (error) {
      this.logger.error('Failed to create order', error, { userId: context.user?.id });
      this.metrics.incrementCounter('order_mutations_total', { operation: 'createOrder', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Mutation(() => OrderDto, { name: 'updateOrderStatus' })
  async updateOrderStatus(
    @Args('input') input: UpdateOrderStatusInput,
    @Context() context: any,
  ): Promise<Order> {
    const span = this.tracing.startSpan('order.updateOrderStatus');
    const timer = this.metrics.startTimer('order_mutation_duration', { operation: 'updateOrderStatus' });

    try {
      const userId = context.user?.id;
      const order = await this.orderService.updateOrderStatus(
        input.orderId,
        input.status,
        input.reason,
        userId,
        context.correlationId,
      );
      
      this.logger.info('Order status updated', { 
        orderId: input.orderId, 
        status: input.status, 
        userId 
      });
      this.metrics.incrementCounter('order_mutations_total', { operation: 'updateOrderStatus', status: 'success' });
      
      return order;
    } catch (error) {
      this.logger.error('Failed to update order status', error, { 
        orderId: input.orderId, 
        status: input.status 
      });
      this.metrics.incrementCounter('order_mutations_total', { operation: 'updateOrderStatus', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Mutation(() => OrderDto, { name: 'cancelOrder' })
  async cancelOrder(
    @Args('orderId', { type: () => ID }) orderId: string,
    @Args('reason') reason: string,
    @Context() context: any,
  ): Promise<Order> {
    const span = this.tracing.startSpan('order.cancelOrder');
    const timer = this.metrics.startTimer('order_mutation_duration', { operation: 'cancelOrder' });

    try {
      const userId = context.user?.id;
      const order = await this.orderService.cancelOrder(
        orderId,
        reason,
        userId,
        context.correlationId,
      );
      
      this.logger.info('Order cancelled', { orderId, reason, userId });
      this.metrics.incrementCounter('order_mutations_total', { operation: 'cancelOrder', status: 'success' });
      
      return order;
    } catch (error) {
      this.logger.error('Failed to cancel order', error, { orderId, reason });
      this.metrics.incrementCounter('order_mutations_total', { operation: 'cancelOrder', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  // Field resolvers
  @ResolveField('items')
  async getOrderItems(@Parent() order: Order): Promise<OrderItem[]> {
    return this.orderItemRepository.findByOrderId(order.id);
  }

  @ResolveField('finalAmount')
  getFinalAmount(@Parent() order: Order): number {
    return order.finalAmount;
  }

  @ResolveField('itemCount')
  getItemCount(@Parent() order: Order): number {
    return order.itemCount;
  }

  @ResolveField('canBeCancelled')
  getCanBeCancelled(@Parent() order: Order): boolean {
    return order.canBeCancelled;
  }

  @ResolveField('isCompleted')
  getIsCompleted(@Parent() order: Order): boolean {
    return order.isCompleted;
  }
}