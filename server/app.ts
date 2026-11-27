import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import { env, isProduction } from './config/env';
import { prisma } from './lib/prisma';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter, requestContext, requireJsonForMutations } from './middleware/security';
import { requireSession } from './middleware/session';
import { chatRouter } from './modules/chat/chat.routes';
import { imageRouter } from './modules/images/image.routes';
import { plannerRouter } from './modules/planner/planner.routes';
import { recipeRouter } from './modules/recipes/recipe.routes';
import { sessionRouter } from './modules/session/session.routes';

/**
 * Crea l'app Express con tutte le API. Separata da index.ts (che aggiunge
 * Vite o i file statici) così i test possono usarla senza frontend.
 */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // dietro un reverse proxy (Render, Railway, Fly…) per IP e cookie secure

  app.use(requestContext);
  app.use(
    helmet({
      // In sviluppo Vite inietta script inline per l'HMR: la CSP rigida vale solo in produzione.
      contentSecurityPolicy: isProduction
        ? {
            directives: {
              'img-src': ["'self'", 'data:', 'https:'],
              'font-src': ["'self'", 'https://fonts.gstatic.com'],
              'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            },
          }
        : false,
    }),
  );

  // CORS: necessario solo se il frontend è servito da un'altra origine.
  if (env.CORS_ORIGINS.length) {
    app.use(
      '/api',
      cors({
        origin: env.CORS_ORIGINS,
        credentials: true, // permette l'invio del cookie di sessione
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
        exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy'],
      }),
    );
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const api = Router();
  api.use(apiLimiter);
  // Le foto viaggiano come corpo binario (image/*): montate prima della guardia JSON.
  api.use('/images', imageRouter);
  api.use(requireJsonForMutations);

  api.get('/health', async (_req, res) => {
    let database = 'ok';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'unavailable';
    }
    res.status(database === 'ok' ? 200 : 503).json({ ok: database === 'ok', database, assistant: 'local' });
  });

  api.use('/session', sessionRouter);
  api.use('/recipes', requireSession, recipeRouter);
  api.use('/planner', requireSession, plannerRouter);
  api.use('/chat', requireSession, chatRouter);

  api.use(notFoundHandler);
  api.use(errorHandler);
  app.use('/api', api);

  return app;
}
