import jwt from 'jsonwebtoken';
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, User, JWTPayload } from '../types';
import { config } from '../config';
import logger from '../utils/logger';
import { authenticationAttempts } from '../utils/metrics';

export const authenticateToken = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    authenticationAttempts.inc({ status: 'missing_token' });
    logger.warn('Authentication failed: No token provided', {
      correlationId: req.correlationId,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    });
    res.status(401).json({ error: 'Access token required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as JWTPayload;
    
    const user: User = {
      id: decoded.sub,
      email: decoded.email,
      username: decoded.username,
      role: decoded.role,
      permissions: decoded.permissions,
    };

    req.user = user;
    authenticationAttempts.inc({ status: 'success' });
    
    logger.info('Authentication successful', {
      correlationId: req.correlationId,
      userId: user.id,
      username: user.username,
      role: user.role,
    });

    next();
  } catch (error) {
    authenticationAttempts.inc({ status: 'invalid_token' });
    
    if (error instanceof jwt.TokenExpiredError) {
      logger.warn('Authentication failed: Token expired', {
        correlationId: req.correlationId,
        ip: req.ip,
        error: error.message,
      });
      res.status(401).json({ error: 'Token expired' });
    } else if (error instanceof jwt.JsonWebTokenError) {
      logger.warn('Authentication failed: Invalid token', {
        correlationId: req.correlationId,
        ip: req.ip,
        error: error.message,
      });
      res.status(403).json({ error: 'Invalid token' });
    } else {
      logger.error('Authentication failed: Unexpected error', {
        correlationId: req.correlationId,
        ip: req.ip,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Authentication error' });
    }
  }
};

export const optionalAuth = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    // No token provided, continue without authentication
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as JWTPayload;
    
    const user: User = {
      id: decoded.sub,
      email: decoded.email,
      username: decoded.username,
      role: decoded.role,
      permissions: decoded.permissions,
    };

    req.user = user;
    authenticationAttempts.inc({ status: 'success' });
    
    logger.info('Optional authentication successful', {
      correlationId: req.correlationId,
      userId: user.id,
      username: user.username,
      role: user.role,
    });
  } catch (error) {
    // Invalid token, but continue without authentication
    authenticationAttempts.inc({ status: 'invalid_token_optional' });
    
    logger.warn('Optional authentication failed, continuing without auth', {
      correlationId: req.correlationId,
      ip: req.ip,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }

  next();
};

export const requireRole = (roles: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      logger.warn('Authorization failed: No user in request', {
        correlationId: req.correlationId,
        ip: req.ip,
      });
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      logger.warn('Authorization failed: Insufficient role', {
        correlationId: req.correlationId,
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: roles,
      });
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    logger.info('Authorization successful', {
      correlationId: req.correlationId,
      userId: req.user.id,
      userRole: req.user.role,
      requiredRoles: roles,
    });

    next();
  };
};

export const requirePermission = (permissions: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      logger.warn('Authorization failed: No user in request', {
        correlationId: req.correlationId,
        ip: req.ip,
      });
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const hasPermission = permissions.some(permission => 
      req.user!.permissions.includes(permission)
    );

    if (!hasPermission) {
      logger.warn('Authorization failed: Insufficient permissions', {
        correlationId: req.correlationId,
        userId: req.user.id,
        userPermissions: req.user.permissions,
        requiredPermissions: permissions,
      });
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    logger.info('Permission check successful', {
      correlationId: req.correlationId,
      userId: req.user.id,
      userPermissions: req.user.permissions,
      requiredPermissions: permissions,
    });

    next();
  };
};