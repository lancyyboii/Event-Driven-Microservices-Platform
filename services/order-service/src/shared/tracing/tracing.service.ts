import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { initTracer, JaegerTracer } from 'jaeger-client';
import * as opentracing from 'opentracing';

@Injectable()
export class TracingService {
  private tracer: JaegerTracer;

  constructor(private configService: ConfigService) {}

  async initialize(): Promise<void> {
    const config = {
      serviceName: 'order-service',
      sampler: {
        type: 'const',
        param: parseFloat(this.configService.get('JAEGER_SAMPLE_RATE', '0.1')),
      },
      reporter: {
        logSpans: this.configService.get('NODE_ENV') === 'development',
        agentHost: this.configService.get('JAEGER_AGENT_HOST', 'localhost'),
        agentPort: parseInt(this.configService.get('JAEGER_AGENT_PORT', '6832'), 10),
        collectorEndpoint: this.configService.get('JAEGER_COLLECTOR_ENDPOINT'),
      },
    };

    const options = {
      tags: {
        'order-service.version': '1.0.0',
        'order-service.environment': this.configService.get('NODE_ENV', 'development'),
      },
    };

    this.tracer = initTracer(config, options);
    opentracing.initGlobalTracer(this.tracer);
  }

  getTracer(): opentracing.Tracer {
    return this.tracer || opentracing.globalTracer();
  }

  startSpan(operationName: string, parentSpan?: opentracing.Span): opentracing.Span {
    const tracer = this.getTracer();
    const spanOptions: opentracing.SpanOptions = {};

    if (parentSpan) {
      spanOptions.childOf = parentSpan;
    }

    return tracer.startSpan(operationName, spanOptions);
  }

  finishSpan(span: opentracing.Span, error?: Error): void {
    if (error) {
      span.setTag(opentracing.Tags.ERROR, true);
      span.log({
        event: 'error',
        message: error.message,
        stack: error.stack,
      });
    }
    span.finish();
  }

  injectHeaders(span: opentracing.Span, headers: any): void {
    const tracer = this.getTracer();
    tracer.inject(span, opentracing.FORMAT_HTTP_HEADERS, headers);
  }

  extractSpan(headers: any): opentracing.SpanContext | null {
    const tracer = this.getTracer();
    return tracer.extract(opentracing.FORMAT_HTTP_HEADERS, headers);
  }

  async close(): Promise<void> {
    if (this.tracer) {
      await this.tracer.close();
    }
  }
}