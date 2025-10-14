import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { OrderItem } from '../entities/order-item.entity';

@Injectable()
export class OrderItemRepository {
  constructor(
    @InjectRepository(OrderItem)
    private orderItemRepository: Repository<OrderItem>,
  ) {}

  async create(orderItemData: Partial<OrderItem>): Promise<OrderItem> {
    const orderItem = this.orderItemRepository.create(orderItemData);
    return this.orderItemRepository.save(orderItem);
  }

  async createMany(orderItemsData: Partial<OrderItem>[]): Promise<OrderItem[]> {
    const orderItems = this.orderItemRepository.create(orderItemsData);
    return this.orderItemRepository.save(orderItems);
  }

  async findById(id: string): Promise<OrderItem | null> {
    return this.orderItemRepository.findOne({
      where: { id },
      relations: ['order'],
    });
  }

  async findByOrderId(orderId: string): Promise<OrderItem[]> {
    return this.orderItemRepository.find({
      where: { orderId },
      order: { createdAt: 'ASC' },
    });
  }

  async findByProductId(productId: string): Promise<OrderItem[]> {
    return this.orderItemRepository.find({
      where: { productId },
      relations: ['order'],
      order: { createdAt: 'DESC' },
    });
  }

  async findByProductIds(productIds: string[]): Promise<OrderItem[]> {
    return this.orderItemRepository.find({
      where: { productId: In(productIds) },
      relations: ['order'],
      order: { createdAt: 'DESC' },
    });
  }

  async update(id: string, updateData: Partial<OrderItem>): Promise<OrderItem | null> {
    await this.orderItemRepository.update(id, updateData);
    return this.findById(id);
  }

  async updateQuantity(id: string, quantity: number): Promise<OrderItem | null> {
    await this.orderItemRepository.update(id, { quantity });
    return this.findById(id);
  }

  async updatePrice(id: string, unitPrice: number): Promise<OrderItem | null> {
    await this.orderItemRepository.update(id, { unitPrice });
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.orderItemRepository.delete(id);
    return result.affected > 0;
  }

  async deleteByOrderId(orderId: string): Promise<boolean> {
    const result = await this.orderItemRepository.delete({ orderId });
    return result.affected > 0;
  }

  async findByIds(ids: string[]): Promise<OrderItem[]> {
    return this.orderItemRepository.find({
      where: { id: In(ids) },
      relations: ['order'],
    });
  }

  async getProductSalesStatistics(productId: string): Promise<{
    totalQuantitySold: number;
    totalRevenue: number;
    averageOrderQuantity: number;
    uniqueOrders: number;
  }> {
    const items = await this.findByProductId(productId);

    const totalQuantitySold = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalRevenue = items.reduce((sum, item) => sum + item.totalAmount, 0);
    const uniqueOrders = new Set(items.map(item => item.orderId)).size;
    const averageOrderQuantity = uniqueOrders > 0 ? totalQuantitySold / uniqueOrders : 0;

    return {
      totalQuantitySold,
      totalRevenue,
      averageOrderQuantity,
      uniqueOrders,
    };
  }

  async getTopSellingProducts(limit: number = 10): Promise<{
    productId: string;
    productName: string;
    totalQuantitySold: number;
    totalRevenue: number;
    orderCount: number;
  }[]> {
    const result = await this.orderItemRepository
      .createQueryBuilder('item')
      .select('item.productId', 'productId')
      .addSelect('item.productName', 'productName')
      .addSelect('SUM(item.quantity)', 'totalQuantitySold')
      .addSelect('SUM(item.quantity * item.unitPrice)', 'totalRevenue')
      .addSelect('COUNT(DISTINCT item.orderId)', 'orderCount')
      .groupBy('item.productId')
      .addGroupBy('item.productName')
      .orderBy('SUM(item.quantity)', 'DESC')
      .limit(limit)
      .getRawMany();

    return result.map(row => ({
      productId: row.productId,
      productName: row.productName,
      totalQuantitySold: parseInt(row.totalQuantitySold),
      totalRevenue: parseFloat(row.totalRevenue),
      orderCount: parseInt(row.orderCount),
    }));
  }

  async getCategorySalesStatistics(): Promise<{
    categoryId: string;
    categoryName: string;
    totalQuantitySold: number;
    totalRevenue: number;
    orderCount: number;
  }[]> {
    const result = await this.orderItemRepository
      .createQueryBuilder('item')
      .select('item.categoryId', 'categoryId')
      .addSelect('item.categoryName', 'categoryName')
      .addSelect('SUM(item.quantity)', 'totalQuantitySold')
      .addSelect('SUM(item.quantity * item.unitPrice)', 'totalRevenue')
      .addSelect('COUNT(DISTINCT item.orderId)', 'orderCount')
      .where('item.categoryId IS NOT NULL')
      .groupBy('item.categoryId')
      .addGroupBy('item.categoryName')
      .orderBy('SUM(item.quantity)', 'DESC')
      .getRawMany();

    return result.map(row => ({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      totalQuantitySold: parseInt(row.totalQuantitySold),
      totalRevenue: parseFloat(row.totalRevenue),
      orderCount: parseInt(row.orderCount),
    }));
  }

  async findItemsRequiringInventoryUpdate(): Promise<OrderItem[]> {
    return this.orderItemRepository
      .createQueryBuilder('item')
      .leftJoin('item.order', 'order')
      .where('order.status IN (:...statuses)', { 
        statuses: ['confirmed', 'processing'] 
      })
      .andWhere('item.reservationId IS NULL')
      .getMany();
  }

  async updateReservationId(id: string, reservationId: string): Promise<OrderItem | null> {
    await this.orderItemRepository.update(id, { reservationId });
    return this.findById(id);
  }

  async findByReservationId(reservationId: string): Promise<OrderItem[]> {
    return this.orderItemRepository.find({
      where: { reservationId },
      relations: ['order'],
    });
  }

  async clearReservation(id: string): Promise<OrderItem | null> {
    await this.orderItemRepository.update(id, { reservationId: null });
    return this.findById(id);
  }

  async exists(id: string): Promise<boolean> {
    const count = await this.orderItemRepository.count({ where: { id } });
    return count > 0;
  }

  async count(orderId?: string): Promise<number> {
    const where = orderId ? { orderId } : {};
    return this.orderItemRepository.count({ where });
  }

  async getTotalQuantityByOrderId(orderId: string): Promise<number> {
    const result = await this.orderItemRepository
      .createQueryBuilder('item')
      .select('SUM(item.quantity)', 'totalQuantity')
      .where('item.orderId = :orderId', { orderId })
      .getRawOne();

    return parseInt(result?.totalQuantity) || 0;
  }

  async getTotalAmountByOrderId(orderId: string): Promise<number> {
    const result = await this.orderItemRepository
      .createQueryBuilder('item')
      .select('SUM(item.quantity * item.unitPrice - item.discountAmount + item.taxAmount)', 'totalAmount')
      .where('item.orderId = :orderId', { orderId })
      .getRawOne();

    return parseFloat(result?.totalAmount) || 0;
  }
}