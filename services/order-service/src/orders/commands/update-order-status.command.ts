import { ICommand } from '@nestjs/cqrs';
import { OrderStatus } from '../../database/entities/order.entity';

export class UpdateOrderStatusCommand implements ICommand {
  constructor(
    public readonly orderId: string,
    public readonly status: OrderStatus,
    public readonly reason?: string,
    public readonly userId?: string,
    public readonly correlationId?: string,
    public readonly metadata?: {
      userAgent?: string;
      ipAddress?: string;
      source?: string;
    },
  ) {}
}