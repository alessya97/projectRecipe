import path from 'node:path';
import express from 'express';
import { env, isProduction } from './config/env';
import { createApp } from './app';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';

const ROOT = path.resolve(import.meta.dirname, '..');

async function start() {
  const app = createApp();

  if (isProduction) {
    const dist = path.join(ROOT, 'dist');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    // In sviluppo Vite gira come middleware: frontend e API sulla stessa porta,
    // quindi niente CORS e il cookie di sessione funziona senza configurazioni.
    const { createServer } = await import('vite');
    const vite = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  const server = app.listen(env.PORT, () => {
    logger.info('server_started', { port: env.PORT, env: env.NODE_ENV, assistant: 'local' });
    console.log(`\n  Mensa in esecuzione su http://localhost:${env.PORT}\n`);
  });

  const shutdown = (signal: string) => {
    logger.info('server_stopping', { signal });
    server.close(() => {
      prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('server_start_failed', { error: err });
  process.exit(1);
});
