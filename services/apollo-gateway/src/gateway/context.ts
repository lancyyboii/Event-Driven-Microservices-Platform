import { Request, Response } from 'express';
import { ApolloServerPlugin } from '@apollo/server';
import { AuthenticatedRequest, User } from '../types';
import logger from '../utils/logger';

export interface GraphQLContext {
  req: AuthenticatedRequest;
  res: Response;
  user?: User;
  token?: string;
  correlationId: string;
  startTime: number;
  dataSources?: any;
}

// Build GraphQL context from Express request/response
export async function buildContext({ req, res }: { req: Request; res: Response }): Promise<GraphQLContext> {
  const authenticatedReq = req as AuthenticatedRequest;
  
  const context: GraphQLContext = {
    req: authenticatedReq,
    res,
    correlationId: authenticatedReq.correlationId || 'unknown',
    startTime: Date.now(),
    ...(authenticatedReq.user && { user: authenticatedReq.user }),
    ...(authenticatedReq.token && { token: authenticatedReq.token }),
  };

  // Log context creation
  logger.debug('GraphQL context created', {
    correlationId: context.correlationId,
    hasUser: !!context.user,
    hasToken: !!context.token,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
  });

  return context;
}

// Context plugin for Apollo Server
export const contextPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart() {
    return {
      async willSendResponse(requestContext) {
        const { contextValue, response } = requestContext;
        const duration = Date.now() - contextValue.startTime;

        // Log GraphQL operation completion
        logger.info('GraphQL operation completed', {
          correlationId: contextValue.correlationId,
          operationName: requestContext.request.operationName,
          duration,
          hasErrors: response.body.kind === 'single' && response.body.singleResult?.errors && response.body.singleResult.errors.length > 0,
          userId: contextValue.user?.id,
        });

        // Add correlation ID to response headers
        if (contextValue.res && !contextValue.res.headersSent) {
          contextValue.res.setHeader('x-correlation-id', contextValue.correlationId);
        }
      },

      async didEncounterErrors(requestContext) {
        const { contextValue, errors } = requestContext;

        // Log GraphQL errors
        logger.error('GraphQL operation errors', {
          correlationId: contextValue.correlationId,
          operationName: requestContext.request.operationName,
          errors: errors?.map((error: Error) => ({
            message: error.message,
            path: (error as any).path,
            locations: (error as any).locations,
          })),
          userId: contextValue.user?.id,
        });
      },
    };
  },
};

// Helper function to extract user permissions from context
export function getUserPermissions(context: GraphQLContext): string[] {
  if (!context.user) {
    return [];
  }

  const permissions: string[] = [];
  
  // Add role-based permissions
  const userRole = context.user.role;
  switch (userRole) {
    case 'admin':
      permissions.push(
        'user:read', 'user:write', 'user:delete',
        'order:read', 'order:write', 'order:delete',
        'product:read', 'product:write', 'product:delete',
        'payment:read', 'payment:write',
        'analytics:read', 'analytics:write',
        'notification:read', 'notification:write'
      );
      break;
    case 'manager':
      permissions.push(
        'user:read', 'user:write',
        'order:read', 'order:write',
        'product:read', 'product:write',
        'payment:read',
        'analytics:read',
        'notification:read', 'notification:write'
      );
      break;
    case 'user':
      permissions.push(
        'user:read',
        'order:read', 'order:write',
        'product:read',
        'payment:read'
      );
      break;
    case 'guest':
      permissions.push(
        'product:read'
      );
      break;
  }

  // Add explicit permissions
  if (context.user.permissions) {
    permissions.push(...context.user.permissions);
  }

  // Remove duplicates
  return [...new Set(permissions)];
}

// Helper function to check if user has specific permission
export function hasPermission(context: GraphQLContext, permission: string): boolean {
  const userPermissions = getUserPermissions(context);
  return userPermissions.includes(permission);
}

// Helper function to check if user has any of the specified roles
export function hasRole(context: GraphQLContext, roles: string | string[]): boolean {
  if (!context.user) {
    return false;
  }

  const requiredRoles = Array.isArray(roles) ? roles : [roles];
  return requiredRoles.includes(context.user.role);
}

// Helper function to check if user owns a resource
export function isResourceOwner(context: GraphQLContext, resourceUserId: string): boolean {
  if (!context.user) {
    return false;
  }

  return context.user.id === resourceUserId;
}

// Helper function to get user ID from context
export function getUserId(context: GraphQLContext): string | null {
  return context.user?.id || null;
}

// Helper function to require authentication
export function requireAuth(context: GraphQLContext): User {
  if (!context.user) {
    throw new Error('Authentication required');
  }
  return context.user;
}

// Helper function to require specific permission
export function requirePermission(context: GraphQLContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw new Error(`Permission denied: ${permission} required`);
  }
}

// Helper function to require specific role
export function requireRole(context: GraphQLContext, roles: string | string[]): void {
  if (!hasRole(context, roles)) {
    const roleList = Array.isArray(roles) ? roles.join(', ') : roles;
    throw new Error(`Access denied: ${roleList} role required`);
  }
}

// Helper function to require resource ownership or admin role
export function requireOwnershipOrAdmin(context: GraphQLContext, resourceUserId: string): void {
  if (!context.user) {
    throw new Error('Authentication required');
  }

  const isOwner = isResourceOwner(context, resourceUserId);
  const isAdmin = hasRole(context, 'admin');

  if (!isOwner && !isAdmin) {
    throw new Error('Access denied: resource ownership or admin role required');
  }
}