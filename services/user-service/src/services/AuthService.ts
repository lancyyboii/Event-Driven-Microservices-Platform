import { PrismaClient, User, UserSession } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { createLogger, traced } from '@shared/events';

const logger = createLogger('AuthService');

export interface LoginInput {
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthPayload {
  user: User;
  tokens: AuthTokens;
  session: UserSession;
}

export interface JWTPayload {
  userId: string;
  email: string;
  role: string;
  sessionId: string;
  iat: number;
  exp: number;
}

export interface PasswordResetInput {
  email: string;
}

export interface PasswordResetConfirmInput {
  token: string;
  newPassword: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface EmailVerificationInput {
  token: string;
}

export class AuthService {
  private readonly JWT_SECRET: string;
  private readonly JWT_REFRESH_SECRET: string;
  private readonly JWT_EXPIRES_IN: string;
  private readonly JWT_REFRESH_EXPIRES_IN: string;

  constructor(private prisma: PrismaClient) {
    this.JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
    this.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key';
    this.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
    this.JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
  }

  @traced('AuthService.login')
  async login(input: LoginInput): Promise<AuthPayload> {
    try {
      // Find user by email
      const user = await this.prisma.user.findUnique({
        where: { email: input.email.toLowerCase() },
        include: { profile: true },
      });

      if (!user) {
        throw new Error('Invalid credentials');
      }

      if (!user.isActive) {
        throw new Error('Account is deactivated');
      }

      // Verify password
      const isPasswordValid = await bcrypt.compare(input.password, user.password);
      if (!isPasswordValid) {
        throw new Error('Invalid credentials');
      }

      // Create session
      const session = await this.createSession(user.id, input.ipAddress, input.userAgent);

      // Generate tokens
      const tokens = await this.generateTokens(user, session.id);

      // Update last login
      await this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      logger.info('User logged in successfully', {
        userId: user.id,
        email: user.email,
        sessionId: session.id,
      });

      return {
        user,
        tokens,
        session,
      };
    } catch (error) {
      logger.error('Login failed', { email: input.email, error: error.message });
      throw error;
    }
  }

  @traced('AuthService.logout')
  async logout(sessionId: string): Promise<void> {
    try {
      await this.prisma.userSession.update({
        where: { id: sessionId },
        data: { isActive: false },
      });

      logger.info('User logged out successfully', { sessionId });
    } catch (error) {
      logger.error('Logout failed', { sessionId, error: error.message });
      throw error;
    }
  }

  @traced('AuthService.refreshToken')
  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, this.JWT_REFRESH_SECRET) as JWTPayload;

      // Find session
      const session = await this.prisma.userSession.findUnique({
        where: { id: decoded.sessionId },
        include: { user: true },
      });

      if (!session || !session.isActive) {
        throw new Error('Invalid refresh token');
      }

      if (!session.user.isActive) {
        throw new Error('Account is deactivated');
      }

      // Update session activity
      await this.prisma.userSession.update({
        where: { id: session.id },
        data: { lastActivity: new Date() },
      });

      // Generate new tokens
      const tokens = await this.generateTokens(session.user, session.id);

      logger.info('Token refreshed successfully', {
        userId: session.user.id,
        sessionId: session.id,
      });

      return tokens;
    } catch (error) {
      logger.error('Token refresh failed', { error: error.message });
      throw error;
    }
  }

  @traced('AuthService.verifyToken')
  async verifyToken(token: string): Promise<JWTPayload> {
    try {
      const decoded = jwt.verify(token, this.JWT_SECRET) as JWTPayload;

      // Verify session is still active
      const session = await this.prisma.userSession.findUnique({
        where: { id: decoded.sessionId },
        include: { user: true },
      });

      if (!session || !session.isActive) {
        throw new Error('Session expired');
      }

      if (!session.user.isActive) {
        throw new Error('Account is deactivated');
      }

      // Update session activity
      await this.prisma.userSession.update({
        where: { id: session.id },
        data: { lastActivity: new Date() },
      });

      return decoded;
    } catch (error) {
      logger.error('Token verification failed', { error: error.message });
      throw error;
    }
  }

  @traced('AuthService.requestPasswordReset')
  async requestPasswordReset(input: PasswordResetInput): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { email: input.email.toLowerCase() },
      });

      if (!user) {
        // Don't reveal if email exists
        logger.info('Password reset requested for non-existent email', { email: input.email });
        return;
      }

      // Generate reset token
      const resetToken = crypto.randomBytes(32).toString('hex');
      const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetToken: resetToken,
          passwordResetExpiry: resetTokenExpiry,
        },
      });

      // TODO: Send email with reset token
      logger.info('Password reset token generated', {
        userId: user.id,
        email: user.email,
        resetToken, // Remove this in production
      });
    } catch (error) {
      logger.error('Password reset request failed', { email: input.email, error: error.message });
      throw error;
    }
  }

  @traced('AuthService.confirmPasswordReset')
  async confirmPasswordReset(input: PasswordResetConfirmInput): Promise<void> {
    try {
      const user = await this.prisma.user.findFirst({
        where: {
          passwordResetToken: input.token,
          passwordResetExpiry: { gt: new Date() },
        },
      });

      if (!user) {
        throw new Error('Invalid or expired reset token');
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(input.newPassword, 12);

      // Update password and clear reset token
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          passwordResetToken: null,
          passwordResetExpiry: null,
          version: { increment: 1 },
        },
      });

      // Terminate all sessions
      await this.prisma.userSession.updateMany({
        where: { userId: user.id },
        data: { isActive: false },
      });

      logger.info('Password reset completed', { userId: user.id });
    } catch (error) {
      logger.error('Password reset confirmation failed', { error: error.message });
      throw error;
    }
  }

  @traced('AuthService.changePassword')
  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('User not found');
      }

      // Verify current password
      const isCurrentPasswordValid = await bcrypt.compare(input.currentPassword, user.password);
      if (!isCurrentPasswordValid) {
        throw new Error('Current password is incorrect');
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(input.newPassword, 12);

      // Update password
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          password: hashedPassword,
          version: { increment: 1 },
        },
      });

      // Terminate all other sessions except current one
      // Note: This would require session context to preserve current session
      await this.prisma.userSession.updateMany({
        where: { userId },
        data: { isActive: false },
      });

      logger.info('Password changed successfully', { userId });
    } catch (error) {
      logger.error('Password change failed', { userId, error: error.message });
      throw error;
    }
  }

  @traced('AuthService.requestEmailVerification')
  async requestEmailVerification(userId: string): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('User not found');
      }

      if (user.emailVerified) {
        throw new Error('Email already verified');
      }

      // Generate verification token
      const verificationToken = crypto.randomBytes(32).toString('hex');
      const verificationTokenExpiry = new Date(Date.now() + 86400000); // 24 hours

      await this.prisma.user.update({
        where: { id: userId },
        data: {
          emailVerificationToken: verificationToken,
          emailVerificationExpiry: verificationTokenExpiry,
        },
      });

      // TODO: Send verification email
      logger.info('Email verification token generated', {
        userId,
        verificationToken, // Remove this in production
      });
    } catch (error) {
      logger.error('Email verification request failed', { userId, error: error.message });
      throw error;
    }
  }

  @traced('AuthService.verifyEmail')
  async verifyEmail(input: EmailVerificationInput): Promise<void> {
    try {
      const user = await this.prisma.user.findFirst({
        where: {
          emailVerificationToken: input.token,
          emailVerificationExpiry: { gt: new Date() },
        },
      });

      if (!user) {
        throw new Error('Invalid or expired verification token');
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerified: true,
          emailVerificationToken: null,
          emailVerificationExpiry: null,
          version: { increment: 1 },
        },
      });

      logger.info('Email verified successfully', { userId: user.id });
    } catch (error) {
      logger.error('Email verification failed', { error: error.message });
      throw error;
    }
  }

  @traced('AuthService.createSession')
  private async createSession(
    userId: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<UserSession> {
    try {
      return await this.prisma.userSession.create({
        data: {
          userId,
          ipAddress,
          userAgent,
          isActive: true,
          lastActivity: new Date(),
        },
      });
    } catch (error) {
      logger.error('Failed to create session', { userId, error: error.message });
      throw error;
    }
  }

  @traced('AuthService.generateTokens')
  private async generateTokens(user: User, sessionId: string): Promise<AuthTokens> {
    try {
      const payload: Omit<JWTPayload, 'iat' | 'exp'> = {
        userId: user.id,
        email: user.email,
        role: user.role,
        sessionId,
      };

      const accessToken = jwt.sign(payload, this.JWT_SECRET, {
        expiresIn: this.JWT_EXPIRES_IN,
      });

      const refreshToken = jwt.sign(payload, this.JWT_REFRESH_SECRET, {
        expiresIn: this.JWT_REFRESH_EXPIRES_IN,
      });

      // Parse expires in to seconds
      const expiresIn = this.parseExpiresIn(this.JWT_EXPIRES_IN);

      return {
        accessToken,
        refreshToken,
        expiresIn,
      };
    } catch (error) {
      logger.error('Failed to generate tokens', { userId: user.id, error: error.message });
      throw error;
    }
  }

  private parseExpiresIn(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)([smhd])$/);
    if (!match) return 900; // Default 15 minutes

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 3600;
      case 'd':
        return value * 86400;
      default:
        return 900;
    }
  }

  @traced('AuthService.cleanupExpiredSessions')
  async cleanupExpiredSessions(): Promise<void> {
    try {
      const expiredDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days ago

      const result = await this.prisma.userSession.updateMany({
        where: {
          lastActivity: { lt: expiredDate },
          isActive: true,
        },
        data: { isActive: false },
      });

      logger.info('Expired sessions cleaned up', { count: result.count });
    } catch (error) {
      logger.error('Failed to cleanup expired sessions', { error: error.message });
    }
  }
}