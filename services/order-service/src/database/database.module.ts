import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

// Entities
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { OrderEvent } from './entities/order-event.entity';
import { OrderSaga } from './entities/order-saga.entity';

// Repositories
import { OrderRepository } from './repositories/order.repository';
import { OrderItemRepository } from './repositories/order-item.repository';
import { OrderEventRepository } from './repositories/order-event.repository';
import { OrderSagaRepository } from './repositories/order-saga.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      OrderEvent,
      OrderSaga,
    ]),
  ],
  providers: [
    OrderRepository,
    OrderItemRepository,
    OrderEventRepository,
    OrderSagaRepository,
  ],
  exports: [
    TypeOrmModule,
    OrderRepository,
    OrderItemRepository,
    OrderEventRepository,
    OrderSagaRepository,
  ],
})
export class DatabaseModule {}