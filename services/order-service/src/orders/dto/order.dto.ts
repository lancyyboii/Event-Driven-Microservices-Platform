import { ObjectType, Field, ID, Float, Int, InputType, registerEnumType } from '@nestjs/graphql';
import { OrderStatus, PaymentStatus } from '../../database/entities/order.entity';

// Register enums for GraphQL
registerEnumType(OrderStatus, {
  name: 'OrderStatus',
  description: 'The status of an order',
});

registerEnumType(PaymentStatus, {
  name: 'PaymentStatus',
  description: 'The payment status of an order',
});

@ObjectType()
export class AddressDto {
  @Field()
  street: string;

  @Field({ nullable: true })
  street2?: string;

  @Field()
  city: string;

  @Field()
  state: string;

  @Field()
  zipCode: string;

  @Field()
  country: string;

  @Field({ nullable: true })
  firstName?: string;

  @Field({ nullable: true })
  lastName?: string;

  @Field({ nullable: true })
  company?: string;

  @Field({ nullable: true })
  phone?: string;
}

@ObjectType()
export class OrderItemDto {
  @Field(() => ID)
  id: string;

  @Field(() => ID)
  orderId: string;

  @Field(() => ID)
  productId: string;

  @Field()
  productName: string;

  @Field({ nullable: true })
  productSku?: string;

  @Field({ nullable: true })
  productImage?: string;

  @Field(() => Int)
  quantity: number;

  @Field(() => Float)
  unitPrice: number;

  @Field(() => Float)
  totalPrice: number;

  @Field(() => Float, { nullable: true })
  discountAmount?: number;

  @Field(() => Float, { nullable: true })
  taxAmount?: number;

  @Field({ nullable: true })
  category?: string;

  @Field({ nullable: true })
  brand?: string;

  @Field({ nullable: true })
  variantId?: string;

  @Field({ nullable: true })
  variantName?: string;

  @Field({ nullable: true })
  reservationId?: string;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;

  // Computed fields
  @Field(() => Float)
  subtotal: number;

  @Field(() => Float)
  totalAmount: number;

  @Field(() => Float, { nullable: true })
  discountPercentage?: number;

  @Field(() => Float, { nullable: true })
  taxPercentage?: number;
}

@ObjectType()
export class OrderDto {
  @Field(() => ID)
  id: string;

  @Field()
  orderNumber: string;

  @Field(() => ID)
  userId: string;

  @Field(() => OrderStatus)
  status: OrderStatus;

  @Field(() => PaymentStatus)
  paymentStatus: PaymentStatus;

  @Field(() => Float)
  subtotal: number;

  @Field(() => Float)
  taxAmount: number;

  @Field(() => Float)
  shippingAmount: number;

  @Field(() => Float)
  discountAmount: number;

  @Field(() => Float)
  totalAmount: number;

  @Field()
  currency: string;

  @Field(() => [OrderItemDto])
  items: OrderItemDto[];

  @Field(() => AddressDto)
  shippingAddress: AddressDto;

  @Field(() => AddressDto)
  billingAddress: AddressDto;

  @Field({ nullable: true })
  paymentMethod?: string;

  @Field({ nullable: true })
  paymentIntentId?: string;

  @Field({ nullable: true })
  trackingNumber?: string;

  @Field({ nullable: true })
  carrier?: string;

  @Field({ nullable: true })
  estimatedDeliveryDate?: Date;

  @Field({ nullable: true })
  deliveredAt?: Date;

  @Field({ nullable: true })
  couponCode?: string;

  @Field({ nullable: true })
  notes?: string;

  @Field({ nullable: true })
  cancellationReason?: string;

  @Field({ nullable: true })
  refundReason?: string;

  @Field({ nullable: true })
  refundAmount?: number;

  @Field({ nullable: true })
  sagaId?: string;

  @Field(() => Int)
  version: number;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;

  // Computed fields
  @Field(() => Float)
  finalAmount: number;

  @Field(() => Int)
  itemCount: number;

  @Field()
  canBeCancelled: boolean;

  @Field()
  isCompleted: boolean;
}

@ObjectType()
export class PaginatedOrdersDto {
  @Field(() => [OrderDto])
  items: OrderDto[];

  @Field(() => Int)
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int)
  totalPages: number;

  @Field()
  hasNext: boolean;

  @Field()
  hasPrev: boolean;
}

@ObjectType()
export class OrderStatisticsDto {
  @Field(() => Int)
  totalOrders: number;

  @Field(() => Int)
  pendingOrders: number;

  @Field(() => Int)
  confirmedOrders: number;

  @Field(() => Int)
  processingOrders: number;

  @Field(() => Int)
  shippedOrders: number;

  @Field(() => Int)
  deliveredOrders: number;

  @Field(() => Int)
  cancelledOrders: number;

  @Field(() => Int)
  refundedOrders: number;

  @Field(() => Float)
  totalRevenue: number;

  @Field(() => Float)
  averageOrderValue: number;
}

// Input Types
@InputType()
export class AddressInput {
  @Field()
  street: string;

  @Field({ nullable: true })
  street2?: string;

  @Field()
  city: string;

  @Field()
  state: string;

  @Field()
  zipCode: string;

  @Field()
  country: string;

  @Field({ nullable: true })
  firstName?: string;

  @Field({ nullable: true })
  lastName?: string;

  @Field({ nullable: true })
  company?: string;

  @Field({ nullable: true })
  phone?: string;
}

@InputType()
export class CreateOrderItemInput {
  @Field(() => ID)
  productId: string;

  @Field()
  productName: string;

  @Field({ nullable: true })
  productSku?: string;

  @Field({ nullable: true })
  productImage?: string;

  @Field(() => Int)
  quantity: number;

  @Field(() => Float)
  unitPrice: number;

  @Field({ nullable: true })
  category?: string;

  @Field({ nullable: true })
  brand?: string;

  @Field({ nullable: true })
  variantId?: string;

  @Field({ nullable: true })
  variantName?: string;
}

@InputType()
export class CreateOrderInput {
  @Field(() => [CreateOrderItemInput])
  items: CreateOrderItemInput[];

  @Field(() => AddressInput)
  shippingAddress: AddressInput;

  @Field(() => AddressInput)
  billingAddress: AddressInput;

  @Field({ nullable: true })
  paymentMethod?: string;

  @Field({ nullable: true })
  couponCode?: string;

  @Field({ nullable: true })
  notes?: string;
}

@InputType()
export class UpdateOrderStatusInput {
  @Field(() => ID)
  orderId: string;

  @Field(() => OrderStatus)
  status: OrderStatus;

  @Field({ nullable: true })
  reason?: string;
}

@InputType()
export class OrderFiltersInput {
  @Field(() => OrderStatus, { nullable: true })
  status?: OrderStatus;

  @Field(() => PaymentStatus, { nullable: true })
  paymentStatus?: PaymentStatus;

  @Field({ nullable: true })
  startDate?: Date;

  @Field({ nullable: true })
  endDate?: Date;

  @Field(() => Float, { nullable: true })
  minAmount?: number;

  @Field(() => Float, { nullable: true })
  maxAmount?: number;

  @Field({ nullable: true })
  search?: string;
}