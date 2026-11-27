/**
 * Proposta di pasti per il planner, a regole, usando solo il ricettario.
 * Riempie esclusivamente gli slot liberi: i pasti già pianificati non
 * vengono mai sovrascritti da una proposta.
 */
import type { MealTypeName } from '../../../lib/week';
import type { WeekDto } from '../../planner/planner.service';
import type { RecipeWithRelations } from '../../recipes/recipe.service';
import { dayName } from './nlu';

export interface PlanRequest {
  days: number[];
  mealTypes: MealTypeName[];
  servings: number;
  light: boolean;
  quick: boolean;
  hearty: boolean;
  vegetarian: boolean;
  maxKcal: number | null;
  maxMinutes: number | null;
  /** Ricette indicate esplicitamente dall'utente da preferire. */
  preferredIds: string[];
  /** Categorie richieste esplicitamente ("un primo", "un dolce"). */
  categories: string[];
}

export interface ProposedMeal {
  dayIndex: number;
  mealType: MealTypeName;
  recipe: RecipeWithRelations;
  servings: number;
  notes?: string;
}

const MEAL_CATEGORIES: Record<MealTypeName, string[]> = {
  Colazione: ['Colazione'],
  Pranzo: ['Primi', 'Secondi', 'Altro'],
  Cena: ['Secondi', 'Primi', 'Altro'],
  Snack: ['Snack', 'Lievitati', 'Dolci', 'Colazione'],
  Prep: ['Primi', 'Secondi', 'Contorni', 'Lievitati'],
};

const MEAT_FISH = /pollo|tacchino|manzo|maiale|vitello|salmone|tonno|merluzzo|gamber|pesce|prosciutto|pancetta|guanciale|salsiccia|bresaola|speck|carne/;
const isVegetarian = (r: RecipeWithRelations) =>
  r.tags.some((t) => /vegetarian|vegan/i.test(t)) || !r.ingredients.some((i) => MEAT_FISH.test(i.name.toLowerCase()));

const totalTime = (r: RecipeWithRelations) => r.prepTimeMinutes + r.cookTimeMinutes;
/** Ricette adatte a essere cucinate una volta e mangiate più giorni. */
const isBatchFriendly = (r: RecipeWithRelations) =>
  r.baseServings >= 4 || r.tags.some((t) => /meal ?prep|batch|congelabil/i.test(t));

export function proposeMeals(
  req: PlanRequest,
  recipes: RecipeWithRelations[],
  week: WeekDto,
): { meals: ProposedMeal[]; occupied: string[]; unfilled: string[] } {
  const occupiedSlots = new Set(week.slots.map((s) => `${s.dayIndex}|${s.mealType}`));
  const dailyTarget = week.calories.dailyTarget;
  const dayKcal = new Map(week.calories.days.map((d) => [d.dayIndex, d.caloriesPerPerson ?? 0]));

  const meals: ProposedMeal[] = [];
  const occupied: string[] = [];
  const unfilled: string[] = [];
  const uses = new Map<string, number>();

  for (const dayIndex of req.days) {
    const usedToday = new Set(week.slots.filter((s) => s.dayIndex === dayIndex).map((s) => s.recipe.id));

    for (const mealType of req.mealTypes) {
      const label = `${dayName(dayIndex)} ${mealType}`;
      if (occupiedSlots.has(`${dayIndex}|${mealType}`)) {
        occupied.push(label);
        continue;
      }

      const wantedCats = req.categories.length ? req.categories : MEAL_CATEGORIES[mealType];
      let pool = recipes.filter((r) => wantedCats.includes(r.category));
      if (req.vegetarian) pool = pool.filter(isVegetarian);
      if (req.maxKcal !== null) pool = pool.filter((r) => r.caloriesPerServing !== null && r.caloriesPerServing <= req.maxKcal!);
      if (req.maxMinutes !== null) pool = pool.filter((r) => totalTime(r) <= req.maxMinutes!);
      pool = pool.filter((r) => !usedToday.has(r.id));
      // Ogni ricetta al massimo una volta (due se adatta al batch cooking), finché ci sono alternative.
      const fresh = pool.filter((r) => (uses.get(r.id) ?? 0) < (isBatchFriendly(r) ? 2 : 1));
      if (fresh.length) pool = fresh;
      if (!pool.length) {
        unfilled.push(label);
        continue;
      }

      const remaining = dailyTarget !== null ? dailyTarget - (dayKcal.get(dayIndex) ?? 0) : null;
      const score = (r: RecipeWithRelations) => {
        const kcal = r.caloriesPerServing ?? 600;
        let s = 0;
        if (req.preferredIds.includes(r.id)) s += 100;
        if (req.light) s -= kcal / 50;
        if (req.hearty) s += kcal / 100;
        if (req.quick) s -= totalTime(r) / 10;
        // Riutilizzo in ottica meal prep: una ricetta "da batch" già scelta ieri è un vantaggio.
        if (isBatchFriendly(r) && meals.some((m) => m.recipe.id === r.id && m.dayIndex === dayIndex - 1)) s += 4;
        // Resta entro il target giornaliero se impostato.
        if (remaining !== null && kcal > remaining) s -= (kcal - remaining) / 40;
        // Leggera preferenza per le categorie nell'ordine indicato per il pasto.
        s -= wantedCats.indexOf(r.category) * 0.5;
        return s;
      };
      const chosen = [...pool].sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title))[0];

      // Una cottura "doppia dose" copre al massimo due pasti: il riuso si collega
      // solo a una cottura precedente non ancora condivisa, altrimenti è una nuova cottura.
      const batchOrigin = isBatchFriendly(chosen)
        ? meals.find((m) => m.recipe.id === chosen.id && !m.notes)
        : undefined;
      meals.push({
        dayIndex,
        mealType,
        recipe: chosen,
        servings: req.servings,
        notes: batchOrigin ? `Porzioni cucinate ${dayName(batchOrigin.dayIndex).toLowerCase()}` : undefined,
      });
      if (batchOrigin) batchOrigin.notes = `Cucina doppia dose: serve anche ${dayName(dayIndex).toLowerCase()}`;
      uses.set(chosen.id, (uses.get(chosen.id) ?? 0) + 1);
      usedToday.add(chosen.id);
      dayKcal.set(dayIndex, (dayKcal.get(dayIndex) ?? 0) + (chosen.caloriesPerServing ?? 0));
    }
  }
  return { meals, occupied, unfilled };
}
