import { v4 as uuidv4 } from 'uuid';
import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';

export const generateCorrelationId = (): string => {
  return uuidv4();
};

export const correlationMiddleware = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const correlationId = req.headers['x-correlation-id'] as string || generateCorrelationId();
  
  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);
  
  next();
};

export const getCorrelationId = (req: Request): string => {
  return (req as AuthenticatedRequest).correlationId || generateCorrelationId();
};