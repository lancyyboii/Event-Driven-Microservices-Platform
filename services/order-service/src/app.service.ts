import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppService {
  constructor(private readonly configService: ConfigService) {}

  getServiceInfo() {
    return {
      name: 'Order Service',
      version: '1.0.0',
      description: 'Order Service for Event-Driven Microservices Platform',
      environment: this.configService.get('NODE_ENV', 'development'),
      timestamp: new Date().toISOString(),
      features: [
        'Order Management',
        'CQRS Pattern',
        'Event Sourcing',
        'Saga Orchestration',
        'GraphQL Federation',
        'PostgreSQL Database',
        'Kafka Event Publishing',
        'Distributed Tracing',
        'Metrics Collection',
      ],
    };
  }
}