import { isNegligibleUnit, isQuantoBasta } from '../../../src/utils/units';
import { FOODS, type FoodEntry } from './foods';

export type CaloriesSource = 'calculated' | 'estimated' | 'manual' | 'unknown';

/** Minuscolo, senza accenti né punteggiatura: "Olio d’oliva" → "olio d oliva". */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const tokenize = (s: string) => new Set(normalizeText(s).split(' ').filter(Boolean));

/** Indice precalcolato: ogni chiave come insieme di parole. */
const INDEX = FOODS.flatMap((food) =>
  food.keys.map((key) => ({ food, key, tokens: key.split(' ') })),
);

/**
 * Trova l'alimento più specifico: una chiave fa match se tutte le sue parole
 * sono nel nome; vince quella con più parole (poi la più lunga).
 * Es. "Lenticchie rosse o marroni cotte" → "lenticchie cotte", non "lenticchie".
 */
export function findFood(ingredientName: string): FoodEntry | undefined {
  const nameTokens = tokenize(ingredientName);
  let best: { food: FoodEntry; score: number; len: number } | undefined;
  for (const entry of INDEX) {
    if (!entry.tokens.every((t) => nameTokens.has(t))) continue;
    const score = entry.tokens.length;
    if (!best || score > best.score || (score === best.score && entry.key.length > best.len)) {
      best = { food: entry.food, score, len: entry.key.length };
    }
  }
  return best?.food;
}

// ---------------------------------------------------------------------------
// Unità di misura
// ---------------------------------------------------------------------------

export type UnitKind = 'mass' | 'volume' | 'count' | 'other';

const MASS: Record<string, number> = { g: 1, gr: 1, grammo: 1, grammi: 1, mg: 0.001, kg: 1000, hg: 100, etto: 100, etti: 100 };
const VOLUME: Record<string, number> = {
  ml: 1, cl: 10, dl: 100, l: 1000, lt: 1000, litro: 1000, litri: 1000,
  cucchiaio: 15, cucchiai: 15, cucchiaino: 5, cucchiaini: 5,
  tazza: 240, tazze: 240, bicchiere: 200, bicchieri: 200, tazzina: 40,
};
const COUNT = new Set(['pz', 'pezzo', 'pezzi', 'n', 'unita', 'nr', 'num', '']);
const GENERIC_UNITS: Record<string, number> = { pizzico: 0.5, pizzichi: 0.5 };

export const normalizeUnit = (unit: string) => normalizeText(unit).replace(/\s+/g, ' ');

export function unitKind(unit: string): UnitKind {
  const u = normalizeUnit(unit);
  if (u in MASS) return 'mass';
  if (u in VOLUME) return 'volume';
  if (COUNT.has(u)) return 'count';
  return 'other';
}

/** Converte nell'unità base del gruppo (g, ml, pz). */
export function toBaseUnit(quantity: number, unit: string): { quantity: number; unit: string; kind: UnitKind } {
  const u = normalizeUnit(unit);
  if (u in MASS) return { quantity: quantity * MASS[u], unit: 'g', kind: 'mass' };
  if (u in VOLUME) return { quantity: quantity * VOLUME[u], unit: 'ml', kind: 'volume' };
  if (COUNT.has(u)) return { quantity, unit: 'pz', kind: 'count' };
  return { quantity, unit: unit.trim(), kind: 'other' };
}

export interface IngredientCalorieResult {
  calories: number | null;
  source: CaloriesSource;
  grams?: number;
  matchedFood?: string;
  reason?: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Peso in grammi di una quantità, se convertibile per quell'alimento. */
function gramsFor(food: FoodEntry, quantity: number, unit: string): number | null {
  const u = normalizeUnit(unit);
  if (u in MASS) return quantity * MASS[u];
  if (u in VOLUME) return quantity * VOLUME[u] * (food.density ?? 1);
  if (food.units && u in food.units) return quantity * food.units[u];
  if (COUNT.has(u)) return food.pieceGrams !== undefined ? quantity * food.pieceGrams : null;
  if (u in GENERIC_UNITS) return quantity * GENERIC_UNITS[u];
  return null;
}

/** Calcolo deterministico dalle tabelle interne. Mai inventa un valore. */
export function calculateIngredientCalories(
  name: string,
  quantity: number | null,
  unit: string,
): IngredientCalorieResult {
  if (quantity === null || isQuantoBasta(unit)) {
    return { calories: null, source: 'unknown', reason: 'Quantità "q.b." non quantificabile.' };
  }
  const food = findFood(name);
  if (!food) {
    return { calories: null, source: 'unknown', reason: 'Ingrediente non presente nella tabella nutrizionale.' };
  }
  const grams = gramsFor(food, quantity, unit);
  if (grams === null) {
    return {
      calories: null,
      source: 'unknown',
      matchedFood: food.name,
      reason: `Unità "${unit}" non convertibile in grammi per ${food.name}.`,
    };
  }
  return {
    calories: round1((grams * food.kcal100) / 100),
    source: 'calculated',
    grams: round1(grams),
    matchedFood: food.name,
  };
}

// ---------------------------------------------------------------------------
// Aggregazione a livello di ricetta
// ---------------------------------------------------------------------------

export interface IngredientCaloriesInput {
  calories: number | null;
  caloriesSource: CaloriesSource;
  /** Se presente, "q.b." e "pizzico" senza kcal note non abbassano la copertura. */
  unit?: string;
}

export interface RecipeCaloriesSummary {
  totalCalories: number | null;
  caloriesPerServing: number | null;
  caloriesSource: CaloriesSource;
  /** Quota (0..1) di ingredienti con kcal note. < 1 ⇒ valore per difetto. */
  caloriesCoverage: number;
}

/**
 * Regole:
 * - override manuale della ricetta → `manual`, vince sempre;
 * - tutti gli ingredienti noti e nessuna stima AI → `calculated`;
 * - qualche stima AI o qualche ingrediente ignoto → `estimated`
 *   (con `caloriesCoverage` < 1 il totale è un minimo, non il valore reale);
 * - nessun dato → `unknown`, valori null.
 *
 * Gli ingredienti "q.b." o "a pizzico" senza kcal note sono esclusi dal
 * conteggio della copertura: sale, pepe, spezie "quanto basta" non rendono
 * "stimata" una ricetta per il resto calcolata.
 */
export function summarizeRecipeCalories(
  ingredients: IngredientCaloriesInput[],
  baseServings: number,
  manualCaloriesPerServing: number | null,
): RecipeCaloriesSummary {
  const relevant = ingredients.filter((i) => i.calories !== null || !i.unit || !isNegligibleUnit(i.unit));
  const known = relevant.filter((i) => i.calories !== null);
  const coverage = relevant.length === 0 ? 0 : round1((known.length / relevant.length) * 100) / 100;

  if (manualCaloriesPerServing !== null) {
    return {
      caloriesPerServing: round1(manualCaloriesPerServing),
      totalCalories: round1(manualCaloriesPerServing * baseServings),
      caloriesSource: 'manual',
      caloriesCoverage: coverage,
    };
  }
  if (known.length === 0) {
    return { caloriesPerServing: null, totalCalories: null, caloriesSource: 'unknown', caloriesCoverage: 0 };
  }

  const total = known.reduce((sum, i) => sum + (i.calories ?? 0), 0);
  const anyEstimated = known.some((i) => i.caloriesSource === 'estimated');
  const complete = known.length === relevant.length;

  return {
    totalCalories: round1(total),
    caloriesPerServing: round1(total / baseServings),
    caloriesSource: complete && !anyEstimated ? 'calculated' : 'estimated',
    caloriesCoverage: coverage,
  };
}

/** Fattore di scala porzioni richieste / porzioni base. */
export const scaleFactor = (targetServings: number, baseServings: number) =>
  targetServings / (baseServings > 0 ? baseServings : 1);

export { round1 };
