import { IQuery } from '@nestjs/cqrs';

export class GetOrderQuery implements IQuery {
  constructor(
    public readonly orderId: string,
    public readonly userId?: string, // For authorization
  ) {}
}

export class GetOrderByNumberQuery implements IQuery {
  constructor(
    public readonly orderNumber: string,
    public readonly userId?: string, // For authorization
  ) {}
}

export class GetUserOrdersQuery implements IQuery {
  constructor(
    public readonly userId: string,
    public readonly page: number = 1,
    public readonly limit: number = 10,
    public readonly sortBy?: string,
    public readonly sortOrder?: 'ASC' | 'DESC',
  ) {}
}