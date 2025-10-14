import { ICommand } from '@nestjs/cqrs';

export interface CreateOrderItem {
  productId: string;
  productName: string;
  productSku?: string;
  productDescription?: string;
  productImageUrl?: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  taxAmount?: number;
  categoryId?: string;
  categoryName?: string;
  productVariant?: {
    size?: string;
    color?: string;
    material?: string;
    weight?: number;
    dimensions?: {
      length: number;
      width: number;
      height: number;
    };
  };
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone?: string;
}

export class CreateOrderCommand implements ICommand {
  constructor(
    public readonly userId: string,
    public readonly items: CreateOrderItem[],
    public readonly shippingAddress: Address,
    public readonly billingAddress: Address,
    public readonly paymentMethod?: string,
    public readonly couponCode?: string,
    public readonly notes?: string,
    public readonly correlationId?: string,
    public readonly metadata?: {
      userAgent?: string;
      ipAddress?: string;
      source?: string;
    },
  ) {}
}