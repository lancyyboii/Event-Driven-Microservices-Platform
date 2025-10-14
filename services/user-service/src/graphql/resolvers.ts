import { GraphQLError } from 'graphql';
import { GraphQLScalarType, Kind } from 'graphql';
import { UserService } from '../services/UserService';
import { AuthService } from '../services/AuthService';
import { createLogger } from '@shared/events';

const logger = createLogger('user-resolvers');

// Custom JSON scalar type
const JSONScalar = new GraphQLScalarType({
  name: 'JSON',
  description: 'JSON custom scalar type',
  serialize(value: any) {
    return value;
  },
  parseValue(value: any) {
    return value;
  },
  parseLiteral(ast) {
    if (ast.kind === Kind.STRING) {
      return JSON.parse(ast.value);
    }
    return null;
  },
});

export function resolvers(userService: UserService, authService: AuthService) {
  return {
    JSON: JSONScalar,

    User: {
      __resolveReference: async (user: { id: string }) => {
        return await userService.findById(user.id);
      },
      fullName: (parent: any) => `${parent.firstName} ${parent.lastName}`,
      profile: async (parent: any) => {
        return await userService.getUserProfile(parent.id);
      },
    },

    Query: {
      me: async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }
        return await userService.findById(context.user.id);
      },

      user: async (_: any, { id }: { id: string }, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        // Users can only view their own profile unless they're admin
        if (context.user.id !== id && context.user.role !== 'ADMIN') {
          throw new GraphQLError('Forbidden', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        const user = await userService.findById(id);
        if (!user) {
          throw new GraphQLError('User not found', {
            extensions: { code: 'NOT_FOUND' },
          });
        }

        return user;
      },

      users: async (
        _: any,
        { filter, pagination }: { filter?: any; pagination?: any },
        context: any
      ) => {
        if (!context.user || context.user.role !== 'ADMIN') {
          throw new GraphQLError('Admin access required', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        return await userService.findMany(filter, pagination);
      },

      mySessions: async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        return await userService.getUserSessions(context.user.id);
      },

      myAuditLogs: async (
        _: any,
        { limit }: { limit?: number },
        context: any
      ) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        return await userService.getUserAuditLogs(context.user.id, limit);
      },

      userAuditLogs: async (
        _: any,
        { userId, limit }: { userId: string; limit?: number },
        context: any
      ) => {
        if (!context.user || context.user.role !== 'ADMIN') {
          throw new GraphQLError('Admin access required', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        return await userService.getUserAuditLogs(userId, limit);
      },
    },

    Mutation: {
      register: async (_: any, { input }: { input: any }) => {
        try {
          return await authService.register(input);
        } catch (error) {
          logger.error('Registration failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'REGISTRATION_FAILED' },
          });
        }
      },

      login: async (_: any, { input }: { input: any }, context: any) => {
        try {
          const result = await authService.login(input, {
            ipAddress: context.req?.ip,
            userAgent: context.req?.get('User-Agent'),
          });
          return result;
        } catch (error) {
          logger.error('Login failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'LOGIN_FAILED' },
          });
        }
      },

      logout: async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        try {
          await authService.logout(context.user.sessionToken);
          return true;
        } catch (error) {
          logger.error('Logout failed:', error);
          return false;
        }
      },

      refreshToken: async (_: any, { refreshToken }: { refreshToken: string }) => {
        try {
          return await authService.refreshToken(refreshToken);
        } catch (error) {
          logger.error('Token refresh failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'TOKEN_REFRESH_FAILED' },
          });
        }
      },

      updateUser: async (
        _: any,
        { id, input }: { id: string; input: any },
        context: any
      ) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        // Users can only update their own profile unless they're admin
        if (context.user.id !== id && context.user.role !== 'ADMIN') {
          throw new GraphQLError('Forbidden', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        try {
          return await userService.updateUser(id, input, context.user.id);
        } catch (error) {
          logger.error('User update failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'UPDATE_FAILED' },
          });
        }
      },

      updateProfile: async (_: any, { input }: { input: any }, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        try {
          return await userService.updateUserProfile(context.user.id, input);
        } catch (error) {
          logger.error('Profile update failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'UPDATE_FAILED' },
          });
        }
      },

      changePassword: async (
        _: any,
        { input }: { input: any },
        context: any
      ) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        try {
          await authService.changePassword(
            context.user.id,
            input.currentPassword,
            input.newPassword
          );
          return true;
        } catch (error) {
          logger.error('Password change failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'PASSWORD_CHANGE_FAILED' },
          });
        }
      },

      forgotPassword: async (_: any, { input }: { input: any }) => {
        try {
          await authService.forgotPassword(input.email);
          return true;
        } catch (error) {
          logger.error('Forgot password failed:', error);
          // Don't reveal if email exists or not
          return true;
        }
      },

      resetPassword: async (_: any, { input }: { input: any }) => {
        try {
          await authService.resetPassword(input.token, input.newPassword);
          return true;
        } catch (error) {
          logger.error('Password reset failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'PASSWORD_RESET_FAILED' },
          });
        }
      },

      sendVerificationEmail: async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        try {
          await authService.sendVerificationEmail(context.user.id);
          return true;
        } catch (error) {
          logger.error('Send verification email failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'VERIFICATION_EMAIL_FAILED' },
          });
        }
      },

      verifyEmail: async (_: any, { token }: { token: string }) => {
        try {
          await authService.verifyEmail(token);
          return true;
        } catch (error) {
          logger.error('Email verification failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'EMAIL_VERIFICATION_FAILED' },
          });
        }
      },

      terminateSession: async (
        _: any,
        { sessionId }: { sessionId: string },
        context: any
      ) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        try {
          await userService.terminateSession(context.user.id, sessionId);
          return true;
        } catch (error) {
          logger.error('Session termination failed:', error);
          return false;
        }
      },

      terminateAllSessions: async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new GraphQLError('Authentication required', {
            extensions: { code: 'UNAUTHENTICATED' },
          });
        }

        try {
          await userService.terminateAllSessions(context.user.id);
          return true;
        } catch (error) {
          logger.error('All sessions termination failed:', error);
          return false;
        }
      },

      activateUser: async (_: any, { id }: { id: string }, context: any) => {
        if (!context.user || context.user.role !== 'ADMIN') {
          throw new GraphQLError('Admin access required', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        try {
          return await userService.activateUser(id, context.user.id);
        } catch (error) {
          logger.error('User activation failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'ACTIVATION_FAILED' },
          });
        }
      },

      deactivateUser: async (_: any, { id }: { id: string }, context: any) => {
        if (!context.user || context.user.role !== 'ADMIN') {
          throw new GraphQLError('Admin access required', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        try {
          return await userService.deactivateUser(id, context.user.id);
        } catch (error) {
          logger.error('User deactivation failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'DEACTIVATION_FAILED' },
          });
        }
      },

      deleteUser: async (_: any, { id }: { id: string }, context: any) => {
        if (!context.user || context.user.role !== 'ADMIN') {
          throw new GraphQLError('Admin access required', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        try {
          await userService.deleteUser(id, context.user.id);
          return true;
        } catch (error) {
          logger.error('User deletion failed:', error);
          throw new GraphQLError(error.message, {
            extensions: { code: 'DELETION_FAILED' },
          });
        }
      },
    },

    Subscription: {
      userUpdated: {
        subscribe: async (_: any, { userId }: { userId: string }, context: any) => {
          if (!context.user) {
            throw new GraphQLError('Authentication required', {
              extensions: { code: 'UNAUTHENTICATED' },
            });
          }

          // Users can only subscribe to their own updates unless they're admin
          if (context.user.id !== userId && context.user.role !== 'ADMIN') {
            throw new GraphQLError('Forbidden', {
              extensions: { code: 'FORBIDDEN' },
            });
          }

          // Implementation would depend on your subscription mechanism
          // This is a placeholder for the subscription logic
          throw new GraphQLError('Subscriptions not implemented yet', {
            extensions: { code: 'NOT_IMPLEMENTED' },
          });
        },
      },

      userSessionUpdated: {
        subscribe: async (_: any, { userId }: { userId: string }, context: any) => {
          if (!context.user) {
            throw new GraphQLError('Authentication required', {
              extensions: { code: 'UNAUTHENTICATED' },
            });
          }

          // Users can only subscribe to their own session updates
          if (context.user.id !== userId) {
            throw new GraphQLError('Forbidden', {
              extensions: { code: 'FORBIDDEN' },
            });
          }

          // Implementation would depend on your subscription mechanism
          // This is a placeholder for the subscription logic
          throw new GraphQLError('Subscriptions not implemented yet', {
            extensions: { code: 'NOT_IMPLEMENTED' },
          });
        },
      },
    },
  };
}