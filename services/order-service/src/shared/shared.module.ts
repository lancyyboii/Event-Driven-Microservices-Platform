import { Module, Global } from '@nestjs/common';
import { LoggerService } from './logger/logger.service';
import { TracingService } from './tracing/tracing.service';
import { MetricsService } from './metrics/metrics.service';
import { EventBusService } from './events/event-bus.service';
import { KafkaService } from './kafka/kafka.service';

@Global()
@Module({
  providers: [
    LoggerService,
    TracingService,
    MetricsService,
    EventBusService,
    KafkaService,
  ],
  exports: [
    LoggerService,
    TracingService,
    MetricsService,
    EventBusService,
    KafkaService,
  ],
})
export class SharedModule {}