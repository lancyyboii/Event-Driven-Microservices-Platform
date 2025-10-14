import { Resolver, Query, Args, ID, ResolveField, Parent } from '@nestjs/graphql';
import { OrderItemRepository } from '../../database/repositories/order-item.repository';
import { LoggerService } from '../../shared/logger/logger.service';
import { MetricsService } from '../../shared/metrics/metrics.service';
import { TracingService } from '../../shared/tracing/tracing.service';
import { OrderItemDto } from '../dto/order.dto';
import { OrderItem } from '../../database/entities/order-item.entity';

@Resolver(() => OrderItemDto)
export class OrderItemResolver {
  constructor(
    private orderItemRepository: OrderItemRepository,
    private logger: LoggerService,
    private metrics: MetricsService,
    private tracing: TracingService,
  ) {}

  @Query(() => [OrderItemDto], { name: 'orderItems' })
  async getOrderItems(
    @Args('orderId', { type: () => ID }) orderId: string,
  ): Promise<OrderItem[]> {
    const span = this.tracing.startSpan('orderItem.getOrderItems');
    const timer = this.metrics.startTimer('order_item_query_duration', { operation: 'getOrderItems' });

    try {
      const items = await this.orderItemRepository.findByOrderId(orderId);
      
      this.logger.info('Order items retrieved', { orderId, count: items.length });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getOrderItems', status: 'success' });
      
      return items;
    } catch (error) {
      this.logger.error('Failed to get order items', error, { orderId });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getOrderItems', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => OrderItemDto, { name: 'orderItem' })
  async getOrderItem(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<OrderItem> {
    const span = this.tracing.startSpan('orderItem.getOrderItem');
    const timer = this.metrics.startTimer('order_item_query_duration', { operation: 'getOrderItem' });

    try {
      const item = await this.orderItemRepository.findById(id);
      
      if (!item) {
        throw new Error(`Order item with ID ${id} not found`);
      }
      
      this.logger.info('Order item retrieved', { itemId: id });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getOrderItem', status: 'success' });
      
      return item;
    } catch (error) {
      this.logger.error('Failed to get order item', error, { itemId: id });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getOrderItem', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => [OrderItemDto], { name: 'productOrderItems' })
  async getProductOrderItems(
    @Args('productId', { type: () => ID }) productId: string,
  ): Promise<OrderItem[]> {
    const span = this.tracing.startSpan('orderItem.getProductOrderItems');
    const timer = this.metrics.startTimer('order_item_query_duration', { operation: 'getProductOrderItems' });

    try {
      const items = await this.orderItemRepository.findByProductId(productId);
      
      this.logger.info('Product order items retrieved', { productId, count: items.length });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getProductOrderItems', status: 'success' });
      
      return items;
    } catch (error) {
      this.logger.error('Failed to get product order items', error, { productId });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getProductOrderItems', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => [OrderItemDto], { name: 'topSellingProducts' })
  async getTopSellingProducts(
    @Args('limit', { type: () => Number, defaultValue: 10 }) limit: number = 10,
    @Args('startDate', { nullable: true }) startDate?: Date,
    @Args('endDate', { nullable: true }) endDate?: Date,
  ): Promise<any[]> {
    const span = this.tracing.startSpan('orderItem.getTopSellingProducts');
    const timer = this.metrics.startTimer('order_item_query_duration', { operation: 'getTopSellingProducts' });

    try {
      const products = await this.orderItemRepository.getTopSellingProducts(limit, startDate, endDate);
      
      this.logger.info('Top selling products retrieved', { limit, count: products.length });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getTopSellingProducts', status: 'success' });
      
      return products;
    } catch (error) {
      this.logger.error('Failed to get top selling products', error, { limit });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getTopSellingProducts', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  @Query(() => [OrderItemDto], { name: 'categorySales' })
  async getCategorySales(
    @Args('startDate', { nullable: true }) startDate?: Date,
    @Args('endDate', { nullable: true }) endDate?: Date,
  ): Promise<any[]> {
    const span = this.tracing.startSpan('orderItem.getCategorySales');
    const timer = this.metrics.startTimer('order_item_query_duration', { operation: 'getCategorySales' });

    try {
      const sales = await this.orderItemRepository.getCategorySales(startDate, endDate);
      
      this.logger.info('Category sales retrieved', { count: sales.length });
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getCategorySales', status: 'success' });
      
      return sales;
    } catch (error) {
      this.logger.error('Failed to get category sales', error);
      this.metrics.incrementCounter('order_item_queries_total', { operation: 'getCategorySales', status: 'error' });
      throw error;
    } finally {
      timer();
      span.finish();
    }
  }

  // Field resolvers for computed properties
  @ResolveField('subtotal')
  getSubtotal(@Parent() item: OrderItem): number {
    return item.subtotal;
  }

  @ResolveField('totalAmount')
  getTotalAmount(@Parent() item: OrderItem): number {
    return item.totalAmount;
  }

  @ResolveField('discountPercentage')
  getDiscountPercentage(@Parent() item: OrderItem): number | null {
    return item.discountPercentage;
  }

  @ResolveField('taxPercentage')
  getTaxPercentage(@Parent() item: OrderItem): number | null {
    return item.taxPercentage;
  }
}