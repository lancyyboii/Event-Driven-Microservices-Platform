import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { DatabaseModule } from '../database/database.module';
import { SharedModule } from '../shared/shared.module';

// Sagas
import { OrderProcessingSaga } from './order-processing.saga';

// Event Handlers
import { SagaEventHandler } from './handlers/saga-event.handler';

const Sagas = [
  OrderProcessingSaga,
];

const EventHandlers = [
  SagaEventHandler,
];

@Module({
  imports: [
    CqrsModule,
    DatabaseModule,
    SharedModule,
  ],
  providers: [
    ...Sagas,
    ...EventHandlers,
  ],
  exports: [
    ...Sagas,
  ],
})
export class SagaModule {}