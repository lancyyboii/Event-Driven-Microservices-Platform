import { IntrospectAndCompose, RemoteGraphQLDataSource, ServiceEndpointDefinition } from '@apollo/gateway';
import { GraphQLDataSourceProcessOptions } from '@apollo/gateway/dist/datasources/types';
import { config } from '../config';
import logger from '../utils/logger';
import { subgraphRequestsTotal, subgraphErrorsTotal } from '../utils/metrics';

// Custom data source that adds authentication and monitoring
class AuthenticatedDataSource extends RemoteGraphQLDataSource {
  name?: string;
  override willSendRequest({ request, context }: GraphQLDataSourceProcessOptions) {
    // Add correlation ID to subgraph requests
    if (context['correlationId']) {
      request.http?.headers.set('x-correlation-id', context['correlationId']);
    }

    // Forward authentication token to subgraphs
    if (context['token']) {
      request.http?.headers.set('authorization', `Bearer ${context['token']}`);
    }

    // Add user context if available
    if (context['user']) {
      request.http?.headers.set('x-user-id', context['user'].id);
      request.http?.headers.set('x-user-roles', JSON.stringify(context['user'].roles));
    }

    // Add service identification
    request.http?.headers.set('x-gateway-service', 'apollo-gateway');
    request.http?.headers.set('x-gateway-version', process.env['npm_package_version'] || '1.0.0');

    // Log outgoing request
    logger.debug('Sending request to subgraph', {
      correlationId: context['correlationId'],
      subgraph: this.url,
      operationName: request.operationName,
      query: request.query ? request.query.substring(0, 200) + (request.query.length > 200 ? '...' : '') : '',
    });

    // Increment metrics
    subgraphRequestsTotal.inc();
  }

  override didReceiveResponse({ response, request, context }: any) {
    // Log response
    logger.debug('Received response from subgraph', {
      correlationId: context.correlationId,
      subgraph: this.url,
      operationName: request.operationName,
      statusCode: response.http?.status,
      hasErrors: response.errors && response.errors.length > 0,
    });

    // Track errors
    if (response.errors && response.errors.length > 0) {
      subgraphErrorsTotal.inc();

      logger.warn('Subgraph returned errors', {
        correlationId: context.correlationId,
        subgraph: this.url,
        errors: response.errors,
      });
    }

    return response;
  }

  override didEncounterError(error: Error, { request, context }: any) {
    // Log and track network/transport errors
    logger.error('Subgraph request failed', {
      correlationId: context.correlationId,
      subgraph: this.url,
      operationName: request.operationName,
      error: error.message,
      stack: error.stack,
    });

    subgraphErrorsTotal.inc();

    throw error;
  }
}

// Subgraph configurations
export const subgraphList = [
  {
    name: 'user-service',
    url: config.services.userService.url + '/graphql',
  },
  {
    name: 'order-service', 
    url: config.services.orderService.url + '/graphql',
  },
  {
    name: 'product-service',
    url: config.services.productService.url + '/graphql',
  },
  {
    name: 'payment-service',
    url: config.services.paymentService.url + '/graphql',
  },
  {
    name: 'notification-service',
    url: config.services.notificationService.url + '/graphql',
  },
  {
    name: 'analytics-service',
    url: config.services.analyticsService.url + '/graphql',
  },
];

// Gateway configuration for Apollo Federation
export const gatewayConfig = {
  supergraphSdl: new IntrospectAndCompose({
    subgraphs: subgraphList,
    introspectionHeaders: {
      'x-gateway-service': 'apollo-gateway',
    },
    pollIntervalInMs: config.gateway.pollIntervalMs,
  }),
  buildService(definition: ServiceEndpointDefinition) {
    const { name, url } = definition;
    if (!url) {
      throw new Error(`URL is required for subgraph ${name}`);
    }
    const dataSource = new AuthenticatedDataSource({ url });
    dataSource.name = name;
    return dataSource;
  },
  debug: config.env === 'development',
  logger: {
    debug: (message: string, ...args: any[]) => logger.debug(message, ...args),
    info: (message: string, ...args: any[]) => logger.info(message, ...args),
    warn: (message: string, ...args: any[]) => logger.warn(message, ...args),
    error: (message: string, ...args: any[]) => logger.error(message, ...args),
  },
};

// Health check function for subgraphs
export async function checkSubgraphHealth(): Promise<{
  healthy: boolean;
  subgraphs: Array<{ name: string; url: string; healthy: boolean; error?: string }>;
}> {
  const results = await Promise.allSettled(
    subgraphList.map(async (subgraph) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        
        const response = await fetch(`${subgraph.url.replace('/graphql', '')}/health`, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'x-gateway-service': 'apollo-gateway',
          },
        });
        
        clearTimeout(timeoutId);

        const result: { name: string; url: string; healthy: boolean; error?: string } = {
          name: subgraph.name,
          url: subgraph.url,
          healthy: response.ok,
        };
        
        if (!response.ok) {
          result.error = `HTTP ${response.status}`;
        }
        
        return result;
      } catch (error) {
        return {
          name: subgraph.name,
          url: subgraph.url,
          healthy: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    })
  );

  const subgraphs = results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      const subgraph = subgraphList[index];
      const errorMessage = result.reason instanceof Error ? result.reason.message : String(result.reason);
      return {
        name: subgraph?.name || 'unknown',
        url: subgraph?.url || 'unknown',
        healthy: false,
        error: errorMessage || 'Health check failed',
      };
    }
  });

  const healthy = subgraphs.every((subgraph) => subgraph.healthy);

  logger.info('Subgraph health check completed', {
    healthy,
    healthyCount: subgraphs.filter(s => s.healthy).length,
    totalCount: subgraphs.length,
    unhealthySubgraphs: subgraphs.filter(s => !s.healthy).map(s => s.name),
  });

  return { healthy, subgraphs };
}

// Function to get subgraph schema information
export async function getSubgraphSchemas(): Promise<Array<{
  name: string;
  url: string;
  schema?: string;
  error?: string;
}>> {
  const results = await Promise.allSettled(
    subgraphList.map(async (subgraph) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        
        const response = await fetch(subgraph.url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-gateway-service': 'apollo-gateway',
          },
          body: JSON.stringify({
            query: `
              query GetServiceSDL {
                _service {
                  sdl
                }
              }
            `,
          }),
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data: any = await response.json();
        
        if (data.errors) {
          throw new Error(data.errors.map((e: any) => e.message).join(', '));
        }

        return {
          name: subgraph.name,
          url: subgraph.url,
          schema: data.data?._service?.sdl,
        };
      } catch (error) {
        return {
          name: subgraph.name,
          url: subgraph.url,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    })
  );

  return results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      const subgraph = subgraphList[index];
      return {
        name: subgraph?.name || 'unknown',
        url: subgraph?.url || 'unknown',
        error: (result.reason instanceof Error ? result.reason.message : String(result.reason)) || 'Schema fetch failed',
      };
    }
  });
}