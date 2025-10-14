import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { DatabaseModule } from '../database/database.module';
import { SharedModule } from '../shared/shared.module';

// Command Handlers
import { CreateOrderHandler } from './commands/handlers/create-order.handler';
import { UpdateOrderStatusHandler } from './commands/handlers/update-order-status.handler';

// Query Handlers
import { GetOrderHandler, GetOrderByNumberHandler, GetUserOrdersHandler } from './queries/handlers/get-order.handler';

// GraphQL Resolvers
import { OrderResolver } from './resolvers/order.resolver';
import { OrderItemResolver } from './resolvers/order-item.resolver';

// Services
import { OrderService } from './services/order.service';

const CommandHandlers = [
  CreateOrderHandler,
  UpdateOrderStatusHandler,
];

const QueryHandlers = [
  GetOrderHandler,
  GetOrderByNumberHandler,
  GetUserOrdersHandler,
];

const Resolvers = [
  OrderResolver,
  OrderItemResolver,
];

@Module({
  imports: [
    CqrsModule,
    DatabaseModule,
    SharedModule,
  ],
  providers: [
    ...CommandHandlers,
    ...QueryHandlers,
    ...Resolvers,
    OrderService,
  ],
  exports: [
    OrderService,
  ],
})
export class OrdersModule {}