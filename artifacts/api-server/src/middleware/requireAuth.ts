// @ts-nocheck
import { Request, Response, NextFunction } from 'express';

const PLANNIX_API_URL = process.env.TRAIVO_API_URL || process.env.PLANNIX_API_URL || process.env.KINAB_API_URL || '';
export const IS_MOCK_MODE = !PLANNIX_API_URL || process.env.PLANNIX_MOCK_MODE === 'true' || process.env.KINAB_MOCK_MODE === 'true';
const MOCK_TOKEN = 'mock-driver-token-001';
const MOCK_PRINCIPAL = 'resource:101';

interface CacheEntry {
  principal: string;
  expiresAt: number;
}

const TOKEN_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of TOKEN_CACHE.entries()) {
    if (now >= entry.expiresAt) {
      TOKEN_CACHE.delete(key);
    }
  }
}, 60 * 1000);

async function verifyTokenLive(authHeader: string): Promise<string | null> {
  const cached = TOKEN_CACHE.get(authHeader);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.principal;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`${PLANNIX_API_URL}/api/mobile/me`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.status !== 200) {
      return null;
    }

    const data = await response.json().catch(() => null);
    const resource = data?.resource || data;
    const principal = resource?.id ? `resource:${resource.id}` : (resource?.userId || null);
    if (!principal) {
      return null;
    }

    TOKEN_CACHE.set(authHeader, { principal, expiresAt: Date.now() + CACHE_TTL_MS });
    return principal;
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentisering krävs' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Autentisering krävs' });
    return;
  }

  if (IS_MOCK_MODE) {
    if (token !== MOCK_TOKEN) {
      res.status(401).json({ error: 'Ogiltig autentiseringstoken' });
      return;
    }
    (req as any).authenticatedPrincipal = MOCK_PRINCIPAL;
    next();
    return;
  }

  const principal = await verifyTokenLive(authHeader);
  if (!principal) {
    res.status(401).json({ error: 'Ogiltig eller utgången autentiseringstoken' });
    return;
  }

  (req as any).authenticatedPrincipal = principal;
  next();
}
