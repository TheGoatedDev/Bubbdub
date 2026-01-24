// apps/server/src/middleware/rate-limit.ts

import { rateLimit } from 'express-rate-limit';
import type { Request, Response } from 'express';

// Extend Express Request type to include rate limit info
declare global {
  namespace Express {
    interface Request {
      rateLimit?: {
        limit: number;
        current: number;
        remaining: number;
        resetTime: Date;
      };
    }
  }
}

// Helper to create consistent error responses per CONTEXT.md
// Include retry-after time for helpful verbosity
function createRateLimitHandler(endpoint: string) {
  return (req: Request, res: Response) => {
    const resetTime = req.rateLimit?.resetTime?.getTime() ?? Date.now() + 60000;
    const retryAfter = Math.ceil((resetTime - Date.now()) / 1000);
    res.status(429).json({
      error: 'Rate limit exceeded',
      message: `Too many requests to ${endpoint}. Try again in ${retryAfter} seconds.`,
      retryAfter,
      limit: req.rateLimit?.limit ?? 0,
      remaining: 0,
    });
  };
}

// Per-user key generator
// requireAuth middleware ensures req.user exists on protected routes
function userKeyGenerator(req: Request): string {
  // User ID from authenticated session (requireAuth ensures this exists)
  return req.user?.id ?? 'anonymous';
}

// Session creation: 30 req/min per user (expensive operation)
export const sessionCreateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 30,
  standardHeaders: 'draft-8', // Modern RateLimit header
  legacyHeaders: false,       // No X-RateLimit-* headers
  keyGenerator: userKeyGenerator,
  handler: createRateLimitHandler('session creation'),
  skip: (req) => req.path === '/health',
});

// Panel upload: 60 req/min per user (moderate expense)
export const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  handler: createRateLimitHandler('panel upload'),
});

// Status polling: 120 req/min per user (cheap operation, frequent polling)
export const statusLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  handler: createRateLimitHandler('status check'),
});
