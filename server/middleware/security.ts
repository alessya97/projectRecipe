import { randomUUID } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { readSessionUserId } from './session';

/** Assegna un ID a ogni richiesta (restituito anche negli errori) e logga la durata. */
export const requestContext: RequestHandler = (req, res, next) => {
  const incoming = req.header('x-request-id');
  req.requestId = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('x-request-id', req.requestId);

  if (!req.path.startsWith('/api')) return next();
  const path = req.originalUrl.split('?')[0]; // senza query string (può contenere testo di ricerca)
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    logger.info('http', {
      requestId: req.requestId,
      method: req.method,
      path,
      status: res.statusCode,
      ms: Number((process.hrtime.bigint() - start) / 1_000_000n),
      userId: req.userId,
    });
  });
  next();
};

/**
 * Difesa CSRF aggiuntiva a SameSite=Lax: le richieste che modificano dati e
 * hanno un corpo devono essere `application/json`. Un form HTML cross-site non
 * può inviare JSON senza una preflight CORS, che il server rifiuta.
 */
export const requireJsonForMutations: RequestHandler = (req, _res, next) => {
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  const hasBody = Number(req.header('content-length') ?? 0) > 0 || req.header('transfer-encoding');
  if (mutating && hasBody && !req.is('application/json')) {
    return next(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Usa Content-Type: application/json.'));
  }
  next();
};

const limitHandler =
  (message: string): RequestHandler =>
  (_req, _res, next) =>
    next(new AppError(429, 'RATE_LIMITED', message));

const userOrIpKey = (req: Request) => req.userId ?? ipKeyGenerator(req.ip ?? 'unknown');

/** Limite generale sulle API. */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('Troppe richieste. Riprova tra qualche minuto.'),
});

/**
 * Creazione di nuovi ricettari ospite: limite per IP contro chi riempirebbe il
 * DB di utenti vuoti. Chi ha già una sessione valida non viene conteggiato.
 */
export const sessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 1000 : 20,
  skip: (req) => readSessionUserId(req) !== undefined,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('Troppe nuove sessioni da questa rete. Riprova tra 15 minuti.'),
});

/** Messaggi alla chat, per utente. Va montato dopo requireSession. */
export const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: env.CHAT_RATE_LIMIT_PER_MINUTE,
  keyGenerator: userOrIpKey,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler("Hai inviato molti messaggi all'assistente. Attendi un minuto."),
});
