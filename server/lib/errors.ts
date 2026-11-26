/**
 * Errore applicativo con status HTTP e codice stabile. I controller lanciano
 * AppError; l'error handler centrale lo traduce nel formato:
 *   { error: { code, message, details?, requestId } }
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);

export const unauthorized = (message = 'Autenticazione richiesta.') =>
  new AppError(401, 'UNAUTHORIZED', message);

/**
 * Per risorse di altri utenti rispondiamo 404 (non 403): non riveliamo
 * nemmeno che l'ID esiste.
 */
export const notFound = (resource: string) =>
  new AppError(404, 'NOT_FOUND', `${resource} non trovata.`);

export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);

export const unprocessable = (message: string, details?: unknown) =>
  new AppError(422, 'UNPROCESSABLE', message, details);

export const serviceUnavailable = (message: string) =>
  new AppError(503, 'SERVICE_UNAVAILABLE', message);
