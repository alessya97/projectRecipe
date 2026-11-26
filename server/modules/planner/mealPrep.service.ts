import { prisma } from '../../lib/prisma';
import { dayNameOf, toIsoDate } from '../../lib/week';
import { normalizeText, round1, scaleFactor } from '../nutrition/calories';

const FREEZABLE = /congel|freez/i;

/**
 * Riepilogo meal prep / batch cooking della settimana.
 *
 * La parte deterministica (batch, basi comuni, tempi) è sempre calcolata dal
 * server ed è affidabile. Con `withAi` il testo operativo (summary, timeline,
 * storageTips) viene arricchito dall'AI; se l'AI non risponde si torna alle
 * regole e `degraded` vale true.
 */
export async function getMealPrepPlan(userId: string, weekStart: Date) {
  const plan = await prisma.mealPlan.findUnique({
    where: { userId_weekStart: { userId, weekStart } },
    include: { slots: { include: { recipe: { include: { ingredients: true } } } } },
  });
  const slots = (plan?.slots ?? []).sort((a, b) => a.dayIndex - b.dayIndex);

  // 1. Raggruppa per ricetta: quante porzioni servono in tutta la settimana.
  const byRecipe = new Map<string, (typeof slots)[number][]>();
  for (const s of slots) byRecipe.set(s.recipeId, [...(byRecipe.get(s.recipeId) ?? []), s]);

  const batches = [...byRecipe.values()]
    .map((group) => {
      const r = group[0].recipe;
      const totalServings = group.reduce((n, s) => n + s.servings, 0);
      return {
        recipeId: r.id,
        title: r.title,
        totalServings,
        baseServings: r.baseServings,
        /** Quante volte la ricetta base va moltiplicata per coprire la settimana. */
        scaleFactor: round1(scaleFactor(totalServings, r.baseServings)),
        totalTimeMinutes: r.prepTimeMinutes + r.cookTimeMinutes,
        freezable: r.tags.some((t) => FREEZABLE.test(t)) || FREEZABLE.test(r.mealPrepNotes),
        storageNotes: r.mealPrepNotes,
        occurrences: group.map((s) => ({ day: dayNameOf(s.dayIndex), mealType: s.mealType, servings: s.servings })),
        lastDayIndex: Math.max(...group.map((s) => s.dayIndex)),
        cookInBatch: group.length > 1 || totalServings > r.baseServings,
      };
    })
    .sort((a, b) => b.totalTimeMinutes - a.totalTimeMinutes);

  // 2. Ingredienti condivisi tra più ricette → da lavare/tagliare/cuocere insieme.
  const shared = new Map<string, { name: string; recipes: Set<string> }>();
  for (const [, group] of byRecipe) {
    const r = group[0].recipe;
    for (const ing of r.ingredients) {
      const key = normalizeText(ing.name);
      const entry = shared.get(key) ?? { name: ing.name, recipes: new Set<string>() };
      entry.recipes.add(r.title);
      shared.set(key, entry);
    }
  }
  const sharedIngredients = [...shared.values()]
    .filter((s) => s.recipes.size > 1)
    .map((s) => ({ name: s.name, recipes: [...s.recipes] }));

  // 3. Timeline basata su regole.
  const batchItems = batches.filter((b) => b.cookInBatch);
  const quickItems = batches.filter((b) => !b.cookInBatch);
  const timeline = [
    {
      phase: 'Sessione di prep (domenica)',
      tasks: [
        ...batchItems.map(
          (b) =>
            `Cucina "${b.title}" per ${b.totalServings} porzioni (×${b.scaleFactor} la ricetta base, ~${b.totalTimeMinutes} min).`,
        ),
        ...sharedIngredients.map((s) => `Prepara insieme ${s.name.toLowerCase()} (serve in: ${s.recipes.join(', ')}).`),
      ],
    },
    {
      phase: 'In settimana',
      tasks: quickItems.map(
        (b) => `Prepara al momento "${b.title}" (${b.occurrences.map((o) => `${o.day} ${o.mealType}`).join(', ')}).`,
      ),
    },
  ].filter((p) => p.tasks.length > 0);

  const storageTips = [
    ...batchItems
      .filter((b) => b.lastDayIndex >= 3)
      .map((b) =>
        b.freezable
          ? `"${b.title}" serve fino a ${dayNameOf(b.lastDayIndex)}: congela le porzioni oltre il 3° giorno.`
          : `"${b.title}" serve fino a ${dayNameOf(b.lastDayIndex)}: oltre 3-4 giorni di frigo valuta una seconda cottura a metà settimana.`,
      ),
    ...batches.filter((b) => b.storageNotes).map((b) => `${b.title}: ${b.storageNotes}`),
    'Raffredda i cibi cotti entro 2 ore e conservali in contenitori ermetici a 0-4 °C.',
  ];

  const rules = {
    weekStart: toIsoDate(weekStart),
    summary: slots.length
      ? `${slots.length} pasti in settimana: ${batchItems.length} ricette da cucinare in batch, ${quickItems.length} da preparare al momento.`
      : 'Il planner è vuoto: aggiungi qualche pasto per ottenere il piano di meal prep.',
    estimatedPrepSessionMinutes: batchItems.reduce((n, b) => n + b.totalTimeMinutes, 0),
    batches: batches.map(({ lastDayIndex: _l, ...b }) => b),
    sharedIngredients,
    timeline,
    storageTips,
  };

  return rules;
}
