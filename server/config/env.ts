import 'dotenv/config';
import { z } from 'zod';

/**
 * Variabili d'ambiente validate all'avvio: se manca qualcosa di essenziale il
 * server non parte e stampa un messaggio chiaro invece di fallire a runtime.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url('DATABASE_URL deve essere una connection string PostgreSQL'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve avere almeno 32 caratteri'),
  /** Durata del cookie ospite, rinnovata a ogni visita. Alla scadenza il ricettario del browser non è più raggiungibile. */
  SESSION_EXPIRES_IN_DAYS: z.coerce.number().int().min(1).max(400).default(365),
  /** Origini ammesse per CORS, separate da virgola. Vuoto = solo same-origin. */
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  /** Messaggi alla chat consentiti per utente al minuto. */
  CHAT_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(60),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`\nConfigurazione non valida. Controlla il file .env:\n${issues}\n`);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
