import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { GetOrderQuery, GetOrderByNumberQuery, GetUserOrdersQuery } from '../get-order.query';
import { Order } from '../../../database/entities/order.entity';
import { OrderRepository, PaginatedResult } from '../../../database/repositories/order.repository';
import { LoggerService } from '../../../shared/logger/logger.service';
import { MetricsService } from '../../../shared/metrics/metrics.service';

@Injectable()
@QueryHandler(GetOrderQuery)
export class GetOrderHandler implements IQueryHandler<GetOrderQuery> {
  constructor(
    private orderRepository: OrderRepository,
    private logger: LoggerService,
    private metrics: MetricsService,
  ) {}

  async execute(query: GetOrderQuery): Promise<Order> {
    const startTime = Date.now();

    try {
      this.logger.logRequest('Getting order by ID', {
        orderId: query.orderId,
        userId: query.userId,
      });

      const order = await this.orderRepository.findById(query.orderId);
      
      if (!order) {
        throw new NotFoundException(`Order with ID ${query.orderId} not found`);
      }

      // Check authorization if userId is provided
      if (query.userId && order.userId !== query.userId) {
        throw new ForbiddenException('Access denied to this order');
      }

      this.metrics.recordQueryExecutionTime('GetOrder', Date.now() - startTime);

      return order;

    } catch (error) {
      this.logger.error('Failed to get order', error.stack, 'GetOrderHandler', {
        orderId: query.orderId,
        userId: query.userId,
      });
      throw error;
    }
  }
}

@Injectable()
@QueryHandler(GetOrderByNumberQuery)
export class GetOrderByNumberHandler implements IQueryHandler<GetOrderByNumberQuery> {
  constructor(
    private orderRepository: OrderRepository,
    private logger: LoggerService,
    private metrics: MetricsService,
  ) {}

  async execute(query: GetOrderByNumberQuery): Promise<Order> {
    const startTime = Date.now();

    try {
      this.logger.logRequest('Getting order by number', {
        orderNumber: query.orderNumber,
        userId: query.userId,
      });

      const order = await this.orderRepository.findByOrderNumber(query.orderNumber);
      
      if (!order) {
        throw new NotFoundException(`Order with number ${query.orderNumber} not found`);
      }

      // Check authorization if userId is provided
      if (query.userId && order.userId !== query.userId) {
        throw new ForbiddenException('Access denied to this order');
      }

      this.metrics.recordQueryExecutionTime('GetOrderByNumber', Date.now() - startTime);

      return order;

    } catch (error) {
      this.logger.error('Failed to get order by number', error.stack, 'GetOrderByNumberHandler', {
        orderNumber: query.orderNumber,
        userId: query.userId,
      });
      throw error;
    }
  }
}

@Injectable()
@QueryHandler(GetUserOrdersQuery)
export class GetUserOrdersHandler implements IQueryHandler<GetUserOrdersQuery> {
  constructor(
    private orderRepository: OrderRepository,
    private logger: LoggerService,
    private metrics: MetricsService,
  ) {}

  async execute(query: GetUserOrdersQuery): Promise<PaginatedResult<Order>> {
    const startTime = Date.now();

    try {
      this.logger.logRequest('Getting user orders', {
        userId: query.userId,
        page: query.page,
        limit: query.limit,
      });

      const result = await this.orderRepository.findWithFilters(
        { userId: query.userId },
        {
          page: query.page,
          limit: query.limit,
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
        }
      );

      this.metrics.recordQueryExecutionTime('GetUserOrders', Date.now() - startTime);

      return result;

    } catch (error) {
      this.logger.error('Failed to get user orders', error.stack, 'GetUserOrdersHandler', {
        userId: query.userId,
        page: query.page,
        limit: query.limit,
      });
      throw error;
    }
  }
}