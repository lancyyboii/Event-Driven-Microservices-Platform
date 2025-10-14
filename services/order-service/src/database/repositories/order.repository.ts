import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Between, In } from 'typeorm';
import { Order, OrderStatus, PaymentStatus } from '../entities/order.entity';

export interface OrderFilters {
  userId?: string;
  status?: OrderStatus | OrderStatus[];
  paymentStatus?: PaymentStatus | PaymentStatus[];
  dateFrom?: Date;
  dateTo?: Date;
  minAmount?: number;
  maxAmount?: number;
  search?: string;
}

export interface OrderPagination {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class OrderRepository {
  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
  ) {}

  async create(orderData: Partial<Order>): Promise<Order> {
    const order = this.orderRepository.create(orderData);
    return this.orderRepository.save(order);
  }

  async findById(id: string): Promise<Order | null> {
    return this.orderRepository.findOne({
      where: { id },
      relations: ['items'],
    });
  }

  async findByOrderNumber(orderNumber: string): Promise<Order | null> {
    return this.orderRepository.findOne({
      where: { orderNumber },
      relations: ['items'],
    });
  }

  async findByUserId(userId: string): Promise<Order[]> {
    return this.orderRepository.find({
      where: { userId },
      relations: ['items'],
      order: { createdAt: 'DESC' },
    });
  }

  async findWithFilters(
    filters: OrderFilters,
    pagination: OrderPagination,
  ): Promise<PaginatedResult<Order>> {
    const queryBuilder = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'items');

    // Apply filters
    if (filters.userId) {
      queryBuilder.andWhere('order.userId = :userId', { userId: filters.userId });
    }

    if (filters.status) {
      if (Array.isArray(filters.status)) {
        queryBuilder.andWhere('order.status IN (:...statuses)', { statuses: filters.status });
      } else {
        queryBuilder.andWhere('order.status = :status', { status: filters.status });
      }
    }

    if (filters.paymentStatus) {
      if (Array.isArray(filters.paymentStatus)) {
        queryBuilder.andWhere('order.paymentStatus IN (:...paymentStatuses)', { 
          paymentStatuses: filters.paymentStatus 
        });
      } else {
        queryBuilder.andWhere('order.paymentStatus = :paymentStatus', { 
          paymentStatus: filters.paymentStatus 
        });
      }
    }

    if (filters.dateFrom) {
      queryBuilder.andWhere('order.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    }

    if (filters.dateTo) {
      queryBuilder.andWhere('order.createdAt <= :dateTo', { dateTo: filters.dateTo });
    }

    if (filters.minAmount) {
      queryBuilder.andWhere('order.totalAmount >= :minAmount', { minAmount: filters.minAmount });
    }

    if (filters.maxAmount) {
      queryBuilder.andWhere('order.totalAmount <= :maxAmount', { maxAmount: filters.maxAmount });
    }

    if (filters.search) {
      queryBuilder.andWhere(
        '(order.orderNumber ILIKE :search OR order.notes ILIKE :search OR items.productName ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    // Apply sorting
    const sortBy = pagination.sortBy || 'createdAt';
    const sortOrder = pagination.sortOrder || 'DESC';
    queryBuilder.orderBy(`order.${sortBy}`, sortOrder);

    // Apply pagination
    const offset = (pagination.page - 1) * pagination.limit;
    queryBuilder.skip(offset).take(pagination.limit);

    const [data, total] = await queryBuilder.getManyAndCount();

    return {
      data,
      total,
      page: pagination.page,
      limit: pagination.limit,
      totalPages: Math.ceil(total / pagination.limit),
    };
  }

  async update(id: string, updateData: Partial<Order>): Promise<Order | null> {
    await this.orderRepository.update(id, updateData);
    return this.findById(id);
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order | null> {
    await this.orderRepository.update(id, { status });
    return this.findById(id);
  }

  async updatePaymentStatus(id: string, paymentStatus: PaymentStatus): Promise<Order | null> {
    await this.orderRepository.update(id, { paymentStatus });
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.orderRepository.delete(id);
    return result.affected > 0;
  }

  async findByIds(ids: string[]): Promise<Order[]> {
    return this.orderRepository.find({
      where: { id: In(ids) },
      relations: ['items'],
    });
  }

  async findPendingOrders(): Promise<Order[]> {
    return this.orderRepository.find({
      where: { status: OrderStatus.PENDING },
      relations: ['items'],
      order: { createdAt: 'ASC' },
    });
  }

  async findOrdersForPaymentProcessing(): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.PENDING,
      },
      relations: ['items'],
      order: { createdAt: 'ASC' },
    });
  }

  async findOrdersReadyForShipping(): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        status: OrderStatus.PROCESSING,
        paymentStatus: PaymentStatus.COMPLETED,
      },
      relations: ['items'],
      order: { createdAt: 'ASC' },
    });
  }

  async getOrderStatistics(userId?: string): Promise<{
    totalOrders: number;
    totalAmount: number;
    averageOrderValue: number;
    statusBreakdown: Record<OrderStatus, number>;
    paymentStatusBreakdown: Record<PaymentStatus, number>;
  }> {
    const queryBuilder = this.orderRepository.createQueryBuilder('order');

    if (userId) {
      queryBuilder.where('order.userId = :userId', { userId });
    }

    const orders = await queryBuilder.getMany();

    const totalOrders = orders.length;
    const totalAmount = orders.reduce((sum, order) => sum + Number(order.totalAmount), 0);
    const averageOrderValue = totalOrders > 0 ? totalAmount / totalOrders : 0;

    const statusBreakdown = Object.values(OrderStatus).reduce((acc, status) => {
      acc[status] = orders.filter(order => order.status === status).length;
      return acc;
    }, {} as Record<OrderStatus, number>);

    const paymentStatusBreakdown = Object.values(PaymentStatus).reduce((acc, status) => {
      acc[status] = orders.filter(order => order.paymentStatus === status).length;
      return acc;
    }, {} as Record<PaymentStatus, number>);

    return {
      totalOrders,
      totalAmount,
      averageOrderValue,
      statusBreakdown,
      paymentStatusBreakdown,
    };
  }

  async findOrdersByDateRange(startDate: Date, endDate: Date): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        createdAt: Between(startDate, endDate),
      },
      relations: ['items'],
      order: { createdAt: 'DESC' },
    });
  }

  async incrementVersion(id: string): Promise<void> {
    await this.orderRepository.increment({ id }, 'version', 1);
  }

  async findByVersion(id: string, version: number): Promise<Order | null> {
    return this.orderRepository.findOne({
      where: { id, version },
      relations: ['items'],
    });
  }

  async exists(id: string): Promise<boolean> {
    const count = await this.orderRepository.count({ where: { id } });
    return count > 0;
  }

  async count(filters?: Partial<OrderFilters>): Promise<number> {
    const where: FindOptionsWhere<Order> = {};

    if (filters?.userId) {
      where.userId = filters.userId;
    }

    if (filters?.status) {
      where.status = Array.isArray(filters.status) ? In(filters.status) : filters.status;
    }

    if (filters?.paymentStatus) {
      where.paymentStatus = Array.isArray(filters.paymentStatus) 
        ? In(filters.paymentStatus) 
        : filters.paymentStatus;
    }

    return this.orderRepository.count({ where });
  }
}