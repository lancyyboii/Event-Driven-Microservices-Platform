import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { createLogger } from '@shared/events';

const logger = createLogger('AuthMiddleware');

export interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    role: UserRole;
    sessionId: string;
  };
}

export interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  sessionId: string;
  iat: number;
  exp: number;
}

export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: 'Authorization header is required',
      });
    }

    const token = authHeader.split(' ')[1]; // Bearer <token>

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Token is required',
      });
    }

    const jwtSecret = process.env.JWT_SECRET || 'your-secret-key';
    const decoded = jwt.verify(token, jwtSecret) as JWTPayload;

    // Add user info to request
    (req as AuthenticatedRequest).user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      sessionId: decoded.sessionId,
    };

    next();
  } catch (error) {
    logger.error('Authentication failed', { error: error.message });

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token has expired',
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Authentication failed',
    });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
      }

      if (!allowedRoles.includes(user.role)) {
        logger.warn('Access denied - insufficient role', {
          userId: user.userId,
          userRole: user.role,
          requiredRoles: allowedRoles,
        });

        return res.status(403).json({
          success: false,
          message: 'Insufficient permissions',
        });
      }

      next();
    } catch (error) {
      logger.error('Role check failed', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Authorization check failed',
      });
    }
  };
};

export const requireOwnershipOrRole = (allowedRoles: UserRole[] = []) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const resourceUserId = req.params.id || req.params.userId;

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
      }

      // Allow if user owns the resource
      if (user.userId === resourceUserId) {
        return next();
      }

      // Allow if user has required role
      if (allowedRoles.includes(user.role)) {
        return next();
      }

      logger.warn('Access denied - not owner and insufficient role', {
        userId: user.userId,
        userRole: user.role,
        resourceUserId,
        requiredRoles: allowedRoles,
      });

      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    } catch (error) {
      logger.error('Ownership/role check failed', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Authorization check failed',
      });
    }
  };
};

export const optionalAuth = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return next();
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return next();
    }

    const jwtSecret = process.env.JWT_SECRET || 'your-secret-key';
    const decoded = jwt.verify(token, jwtSecret) as JWTPayload;

    // Add user info to request if token is valid
    (req as AuthenticatedRequest).user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      sessionId: decoded.sessionId,
    };

    next();
  } catch (error) {
    // If token is invalid, continue without user info
    logger.debug('Optional auth failed, continuing without user', { error: error.message });
    next();
  }
};

export const rateLimitByUser = (maxRequests: number, windowMs: number) => {
  const userRequests = new Map<string, { count: number; resetTime: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const identifier = user ? user.userId : req.ip;
      const now = Date.now();

      const userLimit = userRequests.get(identifier);

      if (!userLimit || now > userLimit.resetTime) {
        // Reset or initialize
        userRequests.set(identifier, {
          count: 1,
          resetTime: now + windowMs,
        });
        return next();
      }

      if (userLimit.count >= maxRequests) {
        logger.warn('Rate limit exceeded', {
          identifier,
          count: userLimit.count,
          maxRequests,
        });

        return res.status(429).json({
          success: false,
          message: 'Rate limit exceeded',
          retryAfter: Math.ceil((userLimit.resetTime - now) / 1000),
        });
      }

      userLimit.count++;
      next();
    } catch (error) {
      logger.error('Rate limiting failed', { error: error.message });
      next(); // Continue on error
    }
  };
};

export const requireEmailVerification = (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // This would require fetching user data from database
    // For now, we'll assume email verification is handled elsewhere
    // In a real implementation, you'd check user.emailVerified

    next();
  } catch (error) {
    logger.error('Email verification check failed', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Verification check failed',
    });
  }
};

export const requireActiveUser = (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // This would require fetching user data from database
    // For now, we'll assume active status is handled elsewhere
    // In a real implementation, you'd check user.isActive

    next();
  } catch (error) {
    logger.error('Active user check failed', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'User status check failed',
    });
  }
};