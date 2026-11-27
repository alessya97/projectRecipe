import type { CookieOptions, NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../config/env';
import { unauthorized } from '../lib/errors';

/**
 * Accesso libero, senza login: al primo avvio il browser chiama
 * POST /api/session e riceve un utente "ospite" anonimo, legato a un cookie
 * httpOnly firmato. Ogni browser ha così il proprio ricettario privato, senza
 * email né password, e tutto il resto del backend continua a ragionare per
 * `userId` (isolamento dei dati invariato).
 */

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
    expiresIn: `${env.SESSION_EXPIRES_IN_DAYS}d`,
  });
}

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true, // non leggibile da JavaScript → protetto da XSS
    secure: isProduction, // solo HTTPS in produzione
    sameSite: 'lax', // non inviato in POST cross-site → mitiga CSRF
    path: '/',
    maxAge: env.SESSION_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
  };
}

function extractToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken) return cookieToken;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  return undefined;
}

/** userId della sessione, se il token è presente e valido. Non lancia. */
export function readSessionUserId(req: Request): string | undefined {
  const token = extractToken(req);
  if (!token) return undefined;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: ISSUER });
    return typeof payload !== 'string' && payload.sub ? payload.sub : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Richiede una sessione ospite. Senza sessione risponde 401: il frontend
 * chiama allora POST /api/session e riprova. Accetta il cookie httpOnly
 * (browser) oppure `Authorization: Bearer <token>` (test, Postman).
 */
export function requireSession(req: Request, _res: Response, next: NextFunction) {
  const userId = readSessionUserId(req);
  if (!userId) return next(unauthorized('Sessione assente o scaduta.'));
  req.userId = userId;
  next();
}

/** Da usare nei controller dopo `requireSession`. */
export function currentUserId(req: Request): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}
