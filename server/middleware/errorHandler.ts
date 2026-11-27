import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '../generated/prisma/client';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown; requestId: string };
}

function fromZod(err: ZodError): AppError {
  return new AppError(
    400,
    'VALIDATION_ERROR',
    'Alcuni campi non sono validi.',
    err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  );
}

function fromPrisma(err: Prisma.PrismaClientKnownRequestError): AppError {
  switch (err.code) {
    case 'P2002':
      return new AppError(409, 'CONFLICT', 'Esiste già un elemento con questi dati.');
    case 'P2003':
      return new AppError(409, 'CONFLICT', 'Riferimento non valido: risorsa collegata inesistente.');
    case 'P2025':
      return new AppError(404, 'NOT_FOUND', 'Risorsa non trovata.');
    default:
      return new AppError(500, 'DATABASE_ERROR', 'Errore del database.');
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Endpoint ${req.method} ${req.originalUrl.split('?')[0]} inesistente.`));
};

/**
 * Unico punto in cui gli errori diventano risposte HTTP. Gli errori imprevisti
 * vengono loggati con stack, ma al client arriva solo un messaggio generico.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let appErr: AppError;

  if (err instanceof AppError) appErr = err;
  else if (err instanceof ZodError) appErr = fromZod(err);
  else if (err instanceof Prisma.PrismaClientKnownRequestError) appErr = fromPrisma(err);
  else if (err?.type === 'entity.parse.failed') {
    appErr = new AppError(400, 'INVALID_JSON', 'Il corpo della richiesta non è JSON valido.');
  } else if (err?.type === 'entity.too.large') {
    appErr = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Richiesta troppo grande.');
  } else {
    appErr = new AppError(500, 'INTERNAL_ERROR', 'Errore interno del server.');
  }

  if (appErr.status >= 500) {
    logger.error('request_failed', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      error: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : err,
    });
  }

  const body: ErrorBody = {
    error: {
      code: appErr.code,
      message: appErr.message,
      ...(appErr.details !== undefined ? { details: appErr.details } : {}),
      requestId: req.requestId,
    },
  };
  res.status(appErr.status).json(body);
};
