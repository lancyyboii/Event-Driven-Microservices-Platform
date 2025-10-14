import { PrismaClient, User, UserProfile, UserSession, UserAuditLog, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  EventPublisher,
  createUserEvent,
  UserEventType,
  createEventMetadata,
  createLogger,
  traced,
} from '@shared/events';
import { EventStoreService } from './EventStoreService';

const logger = createLogger('UserService');

export interface CreateUserInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role?: UserRole;
}

export interface UpdateUserInput {
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  isActive?: boolean;
}

export interface UpdateProfileInput {
  dateOfBirth?: string;
  phoneNumber?: string;
  avatar?: string;
  bio?: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  language?: string;
  timezone?: string;
  currency?: string;
  emailNotifications?: boolean;
  smsNotifications?: boolean;
  marketingEmails?: boolean;
}

export interface UsersFilter {
  role?: UserRole;
  isActive?: boolean;
  search?: string;
  createdAfter?: Date;
  createdBefore?: Date;
}

export interface Pagination {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export class UserService {
  constructor(
    private prisma: PrismaClient,
    private eventPublisher: EventPublisher,
    private eventStore: EventStoreService
  ) {}

  @traced('UserService.findById')
  async findById(id: string): Promise<User | null> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id },
        include: {
          profile: true,
        },
      });

      if (user) {
        logger.info('User found', { userId: id });
      }

      return user;
    } catch (error) {
      logger.error('Failed to find user by ID', { userId: id, error: error.message });
      throw error;
    }
  }

  @traced('UserService.findByEmail')
  async findByEmail(email: string): Promise<User | null> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { email: email.toLowerCase() },
        include: {
          profile: true,
        },
      });

      return user;
    } catch (error) {
      logger.error('Failed to find user by email', { email, error: error.message });
      throw error;
    }
  }

  @traced('UserService.createUser')
  async createUser(input: CreateUserInput, createdBy?: string): Promise<User> {
    try {
      // Hash password
      const hashedPassword = await bcrypt.hash(input.password, 12);

      // Create user in transaction
      const user = await this.prisma.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            email: input.email.toLowerCase(),
            password: hashedPassword,
            firstName: input.firstName,
            lastName: input.lastName,
            role: input.role || UserRole.USER,
            version: 1,
            profile: {
              create: {
                language: 'en',
                timezone: 'UTC',
                currency: 'USD',
                emailNotifications: true,
                smsNotifications: false,
                marketingEmails: false,
              },
            },
          },
          include: {
            profile: true,
          },
        });

        // Create audit log
        await this.createAuditLog(newUser.id, 'USER_CREATED', {
          createdBy: createdBy || 'system',
          userRole: newUser.role,
        });

        return newUser;
      });

      // Publish event
      const event = createUserEvent(
        UserEventType.USER_CREATED,
        user.id,
        user.version,
        {
          userId: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isActive: user.isActive,
        },
        createEventMetadata('user-service')
      );

      await this.eventPublisher.publish(event);
      await this.eventStore.saveEvent(event);

      logger.info('User created successfully', {
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      return user;
    } catch (error) {
      logger.error('Failed to create user', { email: input.email, error: error.message });
      throw error;
    }
  }

  @traced('UserService.updateUser')
  async updateUser(id: string, input: UpdateUserInput, updatedBy: string): Promise<User> {
    try {
      const existingUser = await this.findById(id);
      if (!existingUser) {
        throw new Error('User not found');
      }

      const user = await this.prisma.$transaction(async (tx) => {
        const updatedUser = await tx.user.update({
          where: { id },
          data: {
            ...input,
            version: { increment: 1 },
            updatedAt: new Date(),
          },
          include: {
            profile: true,
          },
        });

        // Create audit log
        await this.createAuditLog(id, 'USER_UPDATED', {
          updatedBy,
          changes: input,
          previousData: {
            firstName: existingUser.firstName,
            lastName: existingUser.lastName,
            role: existingUser.role,
            isActive: existingUser.isActive,
          },
        });

        return updatedUser;
      });

      // Publish event
      const event = createUserEvent(
        UserEventType.USER_UPDATED,
        user.id,
        user.version,
        {
          userId: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isActive: user.isActive,
          previousData: {
            firstName: existingUser.firstName,
            lastName: existingUser.lastName,
            role: existingUser.role,
            isActive: existingUser.isActive,
          },
        },
        createEventMetadata('user-service')
      );

      await this.eventPublisher.publish(event);
      await this.eventStore.saveEvent(event);

      logger.info('User updated successfully', {
        userId: user.id,
        changes: input,
        updatedBy,
      });

      return user;
    } catch (error) {
      logger.error('Failed to update user', { userId: id, error: error.message });
      throw error;
    }
  }

  @traced('UserService.updateUserProfile')
  async updateUserProfile(userId: string, input: UpdateProfileInput): Promise<UserProfile> {
    try {
      const profile = await this.prisma.userProfile.upsert({
        where: { userId },
        update: {
          ...input,
          dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : undefined,
          updatedAt: new Date(),
        },
        create: {
          userId,
          ...input,
          dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : undefined,
          language: input.language || 'en',
          timezone: input.timezone || 'UTC',
          currency: input.currency || 'USD',
          emailNotifications: input.emailNotifications ?? true,
          smsNotifications: input.smsNotifications ?? false,
          marketingEmails: input.marketingEmails ?? false,
        },
      });

      // Create audit log
      await this.createAuditLog(userId, 'PROFILE_UPDATED', {
        changes: input,
      });

      // Publish event
      const user = await this.findById(userId);
      if (user) {
        const event = createUserEvent(
          UserEventType.USER_PROFILE_UPDATED,
          userId,
          user.version,
          {
            userId,
          },
          createEventMetadata('user-service')
        );

        await this.eventPublisher.publish(event);
        await this.eventStore.saveEvent(event);
      }

      logger.info('User profile updated successfully', {
        userId,
        changes: input,
      });

      return profile;
    } catch (error) {
      logger.error('Failed to update user profile', { userId, error: error.message });
      throw error;
    }
  }

  @traced('UserService.findMany')
  async findMany(
    filter: UsersFilter = {},
    pagination: Pagination = {}
  ): Promise<PaginatedResult<User>> {
    try {
      const {
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = pagination;

      const skip = (page - 1) * limit;

      // Build where clause
      const where: any = {};

      if (filter.role) {
        where.role = filter.role;
      }

      if (filter.isActive !== undefined) {
        where.isActive = filter.isActive;
      }

      if (filter.search) {
        where.OR = [
          { firstName: { contains: filter.search, mode: 'insensitive' } },
          { lastName: { contains: filter.search, mode: 'insensitive' } },
          { email: { contains: filter.search, mode: 'insensitive' } },
        ];
      }

      if (filter.createdAfter || filter.createdBefore) {
        where.createdAt = {};
        if (filter.createdAfter) {
          where.createdAt.gte = filter.createdAfter;
        }
        if (filter.createdBefore) {
          where.createdAt.lte = filter.createdBefore;
        }
      }

      // Execute queries
      const [users, totalCount] = await Promise.all([
        this.prisma.user.findMany({
          where,
          include: {
            profile: true,
          },
          skip,
          take: limit,
          orderBy: {
            [sortBy]: sortOrder,
          },
        }),
        this.prisma.user.count({ where }),
      ]);

      const totalPages = Math.ceil(totalCount / limit);

      return {
        data: users,
        totalCount,
        totalPages,
        currentPage: page,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      };
    } catch (error) {
      logger.error('Failed to find users', { filter, pagination, error: error.message });
      throw error;
    }
  }

  @traced('UserService.activateUser')
  async activateUser(id: string, activatedBy: string): Promise<User> {
    return this.updateUser(id, { isActive: true }, activatedBy);
  }

  @traced('UserService.deactivateUser')
  async deactivateUser(id: string, deactivatedBy: string): Promise<User> {
    return this.updateUser(id, { isActive: false }, deactivatedBy);
  }

  @traced('UserService.deleteUser')
  async deleteUser(id: string, deletedBy: string): Promise<void> {
    try {
      const user = await this.findById(id);
      if (!user) {
        throw new Error('User not found');
      }

      await this.prisma.$transaction(async (tx) => {
        // Soft delete by deactivating and anonymizing
        await tx.user.update({
          where: { id },
          data: {
            isActive: false,
            email: `deleted_${id}@deleted.com`,
            firstName: 'Deleted',
            lastName: 'User',
            version: { increment: 1 },
          },
        });

        // Create audit log
        await this.createAuditLog(id, 'USER_DELETED', {
          deletedBy,
          originalEmail: user.email,
        });
      });

      // Publish event
      const event = createUserEvent(
        UserEventType.USER_DELETED,
        id,
        user.version + 1,
        {
          userId: id,
        },
        createEventMetadata('user-service')
      );

      await this.eventPublisher.publish(event);
      await this.eventStore.saveEvent(event);

      logger.info('User deleted successfully', {
        userId: id,
        deletedBy,
      });
    } catch (error) {
      logger.error('Failed to delete user', { userId: id, error: error.message });
      throw error;
    }
  }

  @traced('UserService.getUserProfile')
  async getUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      return await this.prisma.userProfile.findUnique({
        where: { userId },
      });
    } catch (error) {
      logger.error('Failed to get user profile', { userId, error: error.message });
      throw error;
    }
  }

  @traced('UserService.getUserSessions')
  async getUserSessions(userId: string): Promise<UserSession[]> {
    try {
      return await this.prisma.userSession.findMany({
        where: { userId, isActive: true },
        orderBy: { lastActivity: 'desc' },
      });
    } catch (error) {
      logger.error('Failed to get user sessions', { userId, error: error.message });
      throw error;
    }
  }

  @traced('UserService.terminateSession')
  async terminateSession(userId: string, sessionId: string): Promise<void> {
    try {
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, userId },
        data: { isActive: false },
      });

      await this.createAuditLog(userId, 'SESSION_TERMINATED', {
        sessionId,
      });

      logger.info('Session terminated', { userId, sessionId });
    } catch (error) {
      logger.error('Failed to terminate session', { userId, sessionId, error: error.message });
      throw error;
    }
  }

  @traced('UserService.terminateAllSessions')
  async terminateAllSessions(userId: string): Promise<void> {
    try {
      await this.prisma.userSession.updateMany({
        where: { userId },
        data: { isActive: false },
      });

      await this.createAuditLog(userId, 'ALL_SESSIONS_TERMINATED', {});

      logger.info('All sessions terminated', { userId });
    } catch (error) {
      logger.error('Failed to terminate all sessions', { userId, error: error.message });
      throw error;
    }
  }

  @traced('UserService.getUserAuditLogs')
  async getUserAuditLogs(userId: string, limit = 50): Promise<UserAuditLog[]> {
    try {
      return await this.prisma.userAuditLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
    } catch (error) {
      logger.error('Failed to get user audit logs', { userId, error: error.message });
      throw error;
    }
  }

  private async createAuditLog(
    userId: string,
    action: string,
    details: any,
    ipAddress?: string,
    userAgent?: string,
    correlationId?: string,
    traceId?: string
  ): Promise<void> {
    try {
      await this.prisma.userAuditLog.create({
        data: {
          userId,
          action,
          details,
          ipAddress,
          userAgent,
          correlationId,
          traceId,
        },
      });
    } catch (error) {
      logger.error('Failed to create audit log', {
        userId,
        action,
        error: error.message,
      });
      // Don't throw here as audit log failure shouldn't break the main operation
    }
  }
}