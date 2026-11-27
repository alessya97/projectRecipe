/**
 * Seed di sviluppo: crea (o ricrea) un utente demo con le ricette di esempio
 * e il piano della settimana corrente. Utile per esplorare i dati con
 * `npm run db:studio`. Nell'app non serve: ogni browser riceve in automatico
 * un proprio ricettario ospite già popolato (POST /api/session).
 */
import { prisma } from '../server/lib/prisma';
import { seedSampleData } from '../server/modules/recipes/sampleRecipes';

const DEMO_EMAIL = 'demo@mensa.local';

async function main() {
  await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });
  await prisma.$transaction(
    async (tx) => {
      const user = await tx.user.create({
        data: { email: DEMO_EMAIL, displayName: 'Utente Demo', dailyCalorieTarget: 2000 },
      });
      await seedSampleData(tx, user.id);
    },
    { timeout: 20_000 },
  );
  console.log(`Seed completato → utente demo ${DEMO_EMAIL}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
