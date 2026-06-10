// @ts-nocheck
import { Request, Response, NextFunction } from 'express';

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

function createStore() {
  const store = new Map<string, RateLimitEntry>();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (now - entry.windowStart > 120_000) {
        store.delete(key);
      }
    }
  }, 5 * 60 * 1000);
  return store;
}

function makeRateLimiter(maxRequests: number, windowMs: number, errorMessage: string) {
  const store = createStore();
  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const resourceId = res.locals.mobileResourceId as string | undefined;
    const ip = req.ip || 'unknown';
    const key = resourceId ? `resource:${resourceId}` : `ip:${ip}`;

    const now = Date.now();
    const entry = store.get(key);

    if (!entry || now - entry.windowStart > windowMs) {
      store.set(key, { count: 1, windowStart: now });
      next();
      return;
    }

    entry.count++;
    if (entry.count > maxRequests) {
      const retryAfter = Math.ceil((windowMs - (now - entry.windowStart)) / 1000);
      res.set('Retry-After', String(retryAfter));
      res.status(429).json({ error: errorMessage });
      return;
    }

    next();
  };
}

export const routingRateLimit = makeRateLimiter(
  10,
  60_000,
  'För många ruttförfrågningar. Försök igen om en stund.'
);

export const optimizationSubmitRateLimit = makeRateLimiter(
  5,
  60_000,
  'För många optimeringsförfrågningar. Försök igen om en stund.'
);

export const optimizationPollRateLimit = makeRateLimiter(
  30,
  60_000,
  'För många statusförfrågningar. Försök igen om en stund.'
);
