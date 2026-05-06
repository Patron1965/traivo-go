import { Request, Response, NextFunction } from 'express';

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

const store = new Map<string, RateLimitEntry>();

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

function cleanup(): void {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (now - entry.windowStart > WINDOW_MS * 2) {
      store.delete(key);
    }
  }
}

setInterval(cleanup, 5 * 60 * 1000);

export function routingRateLimit(req: Request, res: Response, next: NextFunction): void {
  const resourceId = res.locals.mobileResourceId as string | undefined;
  const ip = req.ip || 'unknown';
  const key = resourceId ? `resource:${resourceId}` : `ip:${ip}`;

  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now - entry.windowStart > WINDOW_MS) {
    store.set(key, { count: 1, windowStart: now });
    next();
    return;
  }

  entry.count++;
  if (entry.count > MAX_REQUESTS_PER_WINDOW) {
    const retryAfter = Math.ceil((WINDOW_MS - (now - entry.windowStart)) / 1000);
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({ error: 'För många ruttförfrågningar. Försök igen om en stund.' });
    return;
  }

  next();
}
