import { ApolloServerPlugin, GraphQLRequestListener } from '@apollo/server';
import { GraphQLError } from 'graphql';
import { config } from '../config';
import logger from '../utils/logger';
import { 
  graphqlRequestsTotal, 
  graphqlErrorsTotal, 
  graphqlRequestDuration,
  activeConnections,
  cacheHits,
  cacheMisses 
} from '../utils/metrics';
import { GraphQLContext } from './context';

// Metrics plugin for tracking GraphQL operations
export const metricsPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart(): Promise<GraphQLRequestListener<GraphQLContext>> {
    return {
      async willSendResponse(requestContext) {
        const { contextValue, response, request } = requestContext;
        const duration = Date.now() - contextValue.startTime;
        const operationName = request.operationName || 'unknown';
        const queryString = request.query || '';
        const hasErrors = response.body.kind === 'single' && response.body.singleResult?.errors && response.body.singleResult.errors.length > 0;

        // Update metrics
        graphqlRequestsTotal.inc({
          operation_name: operationName,
          operation_type: queryString.includes('mutation') ? 'mutation' : 'query',
        });

        graphqlRequestDuration.observe(
          { 
            operation_name: operationName,
            operation_type: queryString.includes('mutation') ? 'mutation' : 'query'
          },
          duration / 1000
        );

        if (hasErrors) {
          graphqlErrorsTotal.inc({
            operation_name: operationName,
            operation_type: request.query?.includes('mutation') ? 'mutation' : 'query',
            error_code: 'graphql_error',
          });
        }
      },

      async didEncounterErrors(requestContext) {
        const { errors } = requestContext;

        errors.forEach(() => {
          graphqlErrorsTotal.inc();
        });
      },
    };
  },
};

// Logging plugin for detailed operation logging
export const loggingPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart(): Promise<GraphQLRequestListener<GraphQLContext>> {
    return {
      async didResolveOperation(requestContext) {
        const { contextValue, request } = requestContext;
        
        logger.info('GraphQL operation started', {
          correlationId: contextValue.correlationId,
          operationName: request.operationName,
          operationType: request.operationName ? 'named' : 'anonymous',
          userId: contextValue.user?.id,
          userRoles: contextValue.user?.role,
          variables: config.env === 'development' ? request.variables : undefined,
          query: config.env === 'development' && request.query ? 
            request.query.substring(0, 500) + (request.query.length > 500 ? '...' : '') : 
            undefined,
        });
      },

      async willSendResponse(requestContext) {
        const { contextValue, response, request } = requestContext;
        const duration = Date.now() - contextValue.startTime;
        
        let hasErrors = false;
        let errorCount = 0;
        
        if (response.body.kind === 'single' && response.body.singleResult?.errors) {
          hasErrors = response.body.singleResult.errors.length > 0;
          errorCount = response.body.singleResult.errors.length;
        }

        logger.info('GraphQL operation completed', {
          correlationId: contextValue.correlationId,
          operationName: request.operationName,
          duration,
          hasErrors,
          errorCount,
          userId: contextValue.user?.id,
        });
      },

      async didEncounterErrors(requestContext) {
        const { contextValue, errors, request } = requestContext;

        logger.error('GraphQL operation failed', {
          correlationId: contextValue.correlationId,
          operationName: request.operationName,
          errorCount: errors.length,
          errors: errors.map(error => ({
            message: error.message,
            code: error.extensions?.['code'],
            path: error.path,
            locations: error.locations,
          })),
          userId: contextValue.user?.id,
        });
      },
    };
  },
};

// Security plugin for rate limiting and validation
export const securityPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart(): Promise<GraphQLRequestListener<GraphQLContext>> {
    return {
      async didResolveOperation(requestContext) {
        const { contextValue, request } = requestContext;

        // Check query complexity (basic implementation)
        if (request.query) {
          const queryDepth = calculateQueryDepth(request.query);
          if (queryDepth > config.graphql.maxDepth) {
            throw new GraphQLError(
              `Query depth ${queryDepth} exceeds maximum allowed depth of ${config.graphql.maxDepth}`,
              {
                extensions: {
                  code: 'QUERY_TOO_DEEP',
                  correlationId: contextValue.correlationId,
                },
              }
            );
          }
        }

        // Log security events
        logger.debug('GraphQL security check passed', {
          correlationId: contextValue.correlationId,
          operationName: request.operationName,
          userId: contextValue.user?.id,
          queryDepth: request.query ? calculateQueryDepth(request.query) : 0,
        });
      },
    };
  },
};

// Cache plugin for response caching
export const cachePlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart(): Promise<GraphQLRequestListener<GraphQLContext>> {
    return {
      async willSendResponse(requestContext) {
        const { contextValue, request } = requestContext;
        const operationName = request.operationName || 'unknown';

        // Track cache metrics (this would integrate with actual cache implementation)
        // Note: response.extensions is not available in Apollo Server v4, using a placeholder check
        const cacheHit = false; // This would be determined by actual cache implementation
        
        if (cacheHit) {
          cacheHits.inc();
          
          logger.debug('GraphQL cache hit', {
            correlationId: contextValue.correlationId,
            operationName,
          });
        } else {
          cacheMisses.inc();
          
          logger.debug('GraphQL cache miss', {
            correlationId: contextValue.correlationId,
            operationName,
          });
        }
      },
    };
  },
};

// Connection tracking plugin
export const connectionPlugin: ApolloServerPlugin<GraphQLContext> = {
  async serverWillStart() {
    return {
      async serverWillStop() {
        logger.info('Apollo Server stopping');
      },
    };
  },

  async requestDidStart(): Promise<GraphQLRequestListener<GraphQLContext>> {
    // Increment active connections
    activeConnections.inc();

    return {
      async willSendResponse() {
        // Decrement active connections
        activeConnections.dec();
      },

      async didEncounterErrors() {
        // Decrement active connections on error
        activeConnections.dec();
      },
    };
  },
};

// Error formatting plugin
export const errorFormattingPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart(): Promise<GraphQLRequestListener<GraphQLContext>> {
    return {
      async willSendResponse(requestContext) {
        const { response, contextValue } = requestContext;

        // In Apollo Server v4, error formatting is handled through formatError option
        // This plugin serves as a placeholder for custom error handling logic
        if (response.body.kind === 'single' && response.body.singleResult?.errors) {
          // Log errors with correlation ID for debugging
          logger.debug('GraphQL errors detected', {
            correlationId: contextValue.correlationId,
            errorCount: response.body.singleResult.errors.length,
            errors: response.body.singleResult.errors.map((error: any) => ({
              message: error.message,
              code: error.extensions?.code,
              path: error.path,
            })),
          });
        }
      },
    };
  },
};

// Helper function to calculate query depth (basic implementation)
function calculateQueryDepth(query: string): number {
  // Simple heuristic: count nested levels
  let depth = 0;
  let currentDepth = 0;
  
  for (const char of query) {
    if (char === '{') {
      currentDepth++;
      depth = Math.max(depth, currentDepth);
    } else if (char === '}') {
      currentDepth--;
    }
  }
  
  return depth;
}

// Combine all plugins
export const apolloPlugins = [
  metricsPlugin,
  loggingPlugin,
  securityPlugin,
  cachePlugin,
  connectionPlugin,
  errorFormattingPlugin,
];

// Plugin configuration for different environments
export function getPluginsForEnvironment(env: string) {
  const basePlugins = [metricsPlugin, errorFormattingPlugin, connectionPlugin];
  
  if (env === 'development') {
    return [...basePlugins, loggingPlugin, securityPlugin, cachePlugin];
  }
  
  if (env === 'production') {
    return [...basePlugins, securityPlugin, cachePlugin];
  }
  
  return basePlugins;
}