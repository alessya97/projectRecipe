/**
 * Seed di sviluppo: crea (o ricrea) l'utente demo con le ricette di esempio
 * e il piano della settimana corrente.
 *   Email:    demo@mensa.local
 *   Password: mensa-demo-2026
 */
import bcrypt from 'bcryptjs';
import { prisma } from '../server/lib/prisma';
import { seedSampleData } from '../server/modules/recipes/sampleRecipes';

const DEMO_EMAIL = 'demo@mensa.local';
const DEMO_PASSWORD = 'mensa-demo-2026';

async function main() {
  await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });
  await prisma.$transaction(
    async (tx) => {
      const user = await tx.user.create({
        data: {
          email: DEMO_EMAIL,
          passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
          displayName: 'Utente Demo',
          dailyCalorieTarget: 2000,
        },
      });
      await seedSampleData(tx, user.id);
    },
    { timeout: 20_000 },
  );
  console.log(`Seed completato → ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
