import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
  VersionColumn,
} from 'typeorm';
import { ObjectType, Field, ID, Float, Int, registerEnumType } from '@nestjs/graphql';
import { OrderItem } from './order-item.entity';

export enum OrderStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  PROCESSING = 'processing',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

// Register enums for GraphQL
registerEnumType(OrderStatus, {
  name: 'OrderStatus',
  description: 'Order status enumeration',
});

registerEnumType(PaymentStatus, {
  name: 'PaymentStatus',
  description: 'Payment status enumeration',
});

@ObjectType()
@Entity('orders')
@Index(['userId'])
@Index(['status'])
@Index(['createdAt'])
@Index(['orderNumber'], { unique: true })
export class Order {
  @Field(() => ID)
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Field()
  @Column({ unique: true })
  @Index()
  orderNumber: string;

  @Field()
  @Column('uuid')
  @Index()
  userId: string;

  @Field(() => OrderStatus)
  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING,
  })
  status: OrderStatus;

  @Field(() => PaymentStatus)
  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  paymentStatus: PaymentStatus;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2 })
  totalAmount: number;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  discountAmount: number;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  taxAmount: number;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  shippingAmount: number;

  @Field({ nullable: true })
  @Column({ nullable: true })
  couponCode?: string;

  @Field({ nullable: true })
  @Column('text', { nullable: true })
  notes?: string;

  @Field(() => [OrderItem])
  @OneToMany(() => OrderItem, (orderItem) => orderItem.order, {
    cascade: true,
    eager: true,
  })
  items: OrderItem[];

  // Shipping Information
  @Field()
  @Column('jsonb')
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
  };

  @Field()
  @Column('jsonb')
  billingAddress: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
  };

  // Payment Information
  @Field({ nullable: true })
  @Column({ nullable: true })
  paymentMethod?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  paymentTransactionId?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  paymentGateway?: string;

  // Tracking Information
  @Field({ nullable: true })
  @Column({ nullable: true })
  trackingNumber?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  carrier?: string;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  shippedAt?: Date;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  deliveredAt?: Date;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  cancelledAt?: Date;

  @Field({ nullable: true })
  @Column({ nullable: true })
  cancellationReason?: string;

  // Saga and Event Sourcing
  @Field(() => Int)
  @VersionColumn()
  version: number;

  @Field({ nullable: true })
  @Column({ nullable: true })
  sagaId?: string;

  @Field()
  @CreateDateColumn()
  createdAt: Date;

  @Field()
  @UpdateDateColumn()
  updatedAt: Date;

  // Computed fields
  @Field(() => Float)
  get finalAmount(): number {
    return this.totalAmount - this.discountAmount + this.taxAmount + this.shippingAmount;
  }

  @Field(() => Int)
  get itemCount(): number {
    return this.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;
  }

  @Field(() => Boolean)
  get canBeCancelled(): boolean {
    return [OrderStatus.PENDING, OrderStatus.CONFIRMED].includes(this.status);
  }

  @Field(() => Boolean)
  get isCompleted(): boolean {
    return [OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.REFUNDED].includes(this.status);
  }
}