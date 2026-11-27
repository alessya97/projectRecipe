import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { toIsoDate } from '../../lib/week';
import { normalizeText, round1, scaleFactor, toBaseUnit } from '../nutrition/calories';
import { QB_UNIT, isQuantoBasta } from '../../../src/utils/units';
import { INGREDIENT_AISLES } from '../recipes/recipe.schemas';

export interface ShoppingItem {
  /** Chiave stabile (nome normalizzato + gruppo di unità), usata per le spunte. */
  key: string;
  name: string;
  /** null = "q.b.": da comprare, ma senza una quantità precisa. */
  quantity: number | null;
  unit: string;
  aisle: string;
  checked: boolean;
  recipes: string[];
}

/** 1500 g → 1,5 kg; 1200 ml → 1,2 l. */
function displayUnit(quantity: number, unit: string): { quantity: number | null; unit: string } {
  if (unit === QB_UNIT) return { quantity: null, unit };
  if (unit === 'g' && quantity >= 1000) return { quantity: round1(quantity / 1000), unit: 'kg' };
  if (unit === 'ml' && quantity >= 1000) return { quantity: round1(quantity / 1000), unit: 'l' };
  return { quantity: unit === 'pz' ? Math.round(quantity * 100) / 100 : round1(quantity), unit };
}

/**
 * Lista della spesa aggregata della settimana.
 *
 * Per ogni slot: quantità ingrediente × (porzioni slot / porzioni base).
 * Le quantità si sommano per nome normalizzato e gruppo di unità, con
 * conversione g/kg/hg e ml/l/cucchiai. Unità diverse e non convertibili
 * (es. "1 pz" e "100 g" di cipolla) restano su righe separate.
 * Gli ingredienti "q.b." compaiono una volta sola, senza quantità.
 */
export async function getShoppingList(userId: string, weekStart: Date) {
  const plan = await prisma.mealPlan.findUnique({
    where: { userId_weekStart: { userId, weekStart } },
    include: {
      shoppingState: true,
      slots: {
        include: { recipe: { include: { ingredients: { orderBy: { position: 'asc' } } } } },
      },
    },
  });

  const checked = new Set(plan?.shoppingState.map((c) => c.itemKey) ?? []);
  const map = new Map<string, ShoppingItem & { baseQuantity: number; baseUnit: string }>();

  for (const slot of plan?.slots ?? []) {
    const factor = scaleFactor(slot.servings, slot.recipe.baseServings);
    for (const ing of slot.recipe.ingredients) {
      const base =
        ing.quantity === null || isQuantoBasta(ing.unit)
          ? { quantity: 0, unit: QB_UNIT, kind: 'other' as const }
          : toBaseUnit(ing.quantity * factor, ing.unit);
      const key = `${normalizeText(ing.name)}__${base.kind === 'other' ? normalizeText(base.unit) : base.unit}`;
      const existing = map.get(key);
      if (existing) {
        existing.baseQuantity += base.quantity;
        if (!existing.recipes.includes(slot.recipe.title)) existing.recipes.push(slot.recipe.title);
      } else {
        map.set(key, {
          key,
          name: ing.name,
          quantity: 0,
          unit: base.unit,
          aisle: ing.aisle,
          checked: checked.has(key),
          recipes: [slot.recipe.title],
          baseQuantity: base.quantity,
          baseUnit: base.unit,
        });
      }
    }
  }

  const items: ShoppingItem[] = [...map.values()].map(({ baseQuantity, baseUnit, ...item }) => ({
    ...item,
    ...displayUnit(baseQuantity, baseUnit),
  }));

  const aisleOrder = [...INGREDIENT_AISLES] as string[];
  const aisles = aisleOrder
    .map((aisle) => ({
      aisle,
      items: items.filter((i) => i.aisle === aisle).sort((a, b) => a.name.localeCompare(b.name, 'it')),
    }))
    .concat(
      // Reparti non standard (dati legacy) in coda.
      [...new Set(items.map((i) => i.aisle).filter((a) => !aisleOrder.includes(a)))].map((aisle) => ({
        aisle,
        items: items.filter((i) => i.aisle === aisle),
      })),
    )
    .filter((g) => g.items.length > 0);

  return {
    planId: plan?.id ?? null,
    weekStart: toIsoDate(weekStart),
    aisles,
    totals: { items: items.length, checked: items.filter((i) => i.checked).length },
  };
}

export async function setShoppingCheck(userId: string, weekStart: Date, itemKey: string, checked: boolean) {
  const plan = await prisma.mealPlan.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
  if (!plan) throw notFound('Piano settimanale');
  if (checked) {
    await prisma.shoppingItemCheck.upsert({
      where: { mealPlanId_itemKey: { mealPlanId: plan.id, itemKey } },
      create: { mealPlanId: plan.id, itemKey },
      update: {},
    });
  } else {
    await prisma.shoppingItemCheck.deleteMany({ where: { mealPlanId: plan.id, itemKey } });
  }
  return { itemKey, checked };
}
