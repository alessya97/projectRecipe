/**
 * Eseguito prima di ogni file di test (node --import). Punta il server al
 * database di TEST e applica le migrazioni. Non usa mai DATABASE_URL di
 * sviluppo: i test svuotano le tabelle.
 */
import { execSync } from 'node:child_process';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.error('TEST_DATABASE_URL non impostata: i test non partono per non toccare il DB di sviluppo.');
  process.exit(1);
}
process.env.DATABASE_URL = testUrl;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-123456';

execSync('npx prisma migrate deploy', { env: process.env, stdio: 'ignore' });
