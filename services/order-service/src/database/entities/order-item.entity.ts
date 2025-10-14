import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ObjectType, Field, ID, Float, Int } from '@nestjs/graphql';
import { Order } from './order.entity';

@ObjectType()
@Entity('order_items')
@Index(['orderId'])
@Index(['productId'])
export class OrderItem {
  @Field(() => ID)
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Field()
  @Column('uuid')
  @Index()
  orderId: string;

  @Field()
  @Column('uuid')
  @Index()
  productId: string;

  @Field()
  @Column()
  productName: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  productSku?: string;

  @Field({ nullable: true })
  @Column('text', { nullable: true })
  productDescription?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  productImageUrl?: string;

  @Field(() => Int)
  @Column('int')
  quantity: number;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2 })
  unitPrice: number;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  discountAmount: number;

  @Field(() => Float)
  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  taxAmount: number;

  @Field({ nullable: true })
  @Column({ nullable: true })
  categoryId?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  categoryName?: string;

  // Product variant information
  @Field({ nullable: true })
  @Column('jsonb', { nullable: true })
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

  // Inventory tracking
  @Field({ nullable: true })
  @Column({ nullable: true })
  warehouseId?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  reservationId?: string;

  @Field(() => Order)
  @ManyToOne(() => Order, (order) => order.items, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'orderId' })
  order: Order;

  @Field()
  @CreateDateColumn()
  createdAt: Date;

  @Field()
  @UpdateDateColumn()
  updatedAt: Date;

  // Computed fields
  @Field(() => Float)
  get subtotal(): number {
    return this.quantity * this.unitPrice;
  }

  @Field(() => Float)
  get totalAmount(): number {
    return this.subtotal - this.discountAmount + this.taxAmount;
  }

  @Field(() => Float)
  get discountPercentage(): number {
    return this.subtotal > 0 ? (this.discountAmount / this.subtotal) * 100 : 0;
  }

  @Field(() => Float)
  get taxPercentage(): number {
    return this.subtotal > 0 ? (this.taxAmount / this.subtotal) * 100 : 0;
  }
}