import type { CookieOptions, NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../config/env';
import { unauthorized } from '../lib/errors';

export const SESSION_COOKIE = 'mensa_session';
const ISSUER = 'mensa-api';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
      userId?: string;
    }
  }
}

export function signSessionToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    issuer: ISSUER,
    expiresIn: `${env.JWT_EXPIRES_IN_DAYS}d`,
  });
}

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true, // non leggibile da JavaScript → protetto da XSS
    secure: isProduction, // solo HTTPS in produzione
    sameSite: 'lax', // non inviato in POST cross-site → mitiga CSRF
    path: '/',
    maxAge: env.JWT_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
  };
}

function extractToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken) return cookieToken;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  return undefined;
}

/**
 * Richiede un utente autenticato. Accetta il cookie httpOnly (browser) oppure
 * `Authorization: Bearer <token>` (client mobile, test, Postman).
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
    });
    if (typeof payload === 'string' || !payload.sub) throw new Error('payload non valido');
    req.userId = payload.sub;
    next();
  } catch {
    next(unauthorized('Sessione scaduta o non valida. Effettua di nuovo il login.'));
  }
}

/** Da usare nei controller dopo `requireAuth`. */
export function currentUserId(req: Request): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}
