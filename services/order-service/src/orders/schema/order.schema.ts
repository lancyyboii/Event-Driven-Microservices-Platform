import { Directive, Field, ID, ObjectType } from '@nestjs/graphql';

@ObjectType()
@Directive('@key(fields: "id")')
export class Order {
  @Field(() => ID)
  id: string;

  @Field()
  orderNumber: string;

  @Field(() => ID)
  userId: string;

  // Reference to User entity from User Service
  @Field(() => User)
  user: User;
}

@ObjectType()
@Directive('@key(fields: "id")')
@Directive('@extends')
export class User {
  @Field(() => ID)
  @Directive('@external')
  id: string;

  @Field(() => [Order])
  orders: Order[];
}

@ObjectType()
@Directive('@key(fields: "id")')
export class Product {
  @Field(() => ID)
  @Directive('@external')
  id: string;

  @Field()
  @Directive('@external')
  name: string;

  @Field(() => [OrderItem])
  orderItems: OrderItem[];
}

@ObjectType()
export class OrderItem {
  @Field(() => ID)
  id: string;

  @Field(() => ID)
  productId: string;

  @Field(() => Product)
  product: Product;

  @Field(() => Order)
  order: Order;
}