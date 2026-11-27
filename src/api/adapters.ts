/**
 * Conversione tra i contratti dell'API e i tipi usati dai componenti UI.
 * Tenere qui la mappatura evita di riscrivere i componenti esistenti.
 */
import type {
  DayOfWeek,
  IngredientAisle,
  MealSlot,
  PlannedMeal,
  Recipe,
  RecipeCategory,
} from '../types';
import type { RecipeDto, RecipeInput, ShoppingListDto, WeekDto } from './client';

const UI_SLOTS: MealSlot[] = ['Colazione', 'Pranzo', 'Cena'];

export function toRecipe(dto: RecipeDto): Recipe {
  return {
    id: dto.id,
    title: dto.title,
    category: dto.category as RecipeCategory,
    prepTimeMinutes: dto.totalTimeMinutes,
    servings: dto.baseServings,
    imageUrl: dto.imageUrl ?? '',
    tags: dto.tags,
    mealPrepNotes: dto.mealPrepNotes,
    ingredients: dto.ingredients.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      aisle: i.aisle as IngredientAisle,
      calories: i.calories,
      caloriesSource: i.caloriesSource,
    })),
    steps: dto.steps.map((s) => s.instruction),
    calories: dto.calories,
    manualCaloriesPerServing: dto.calories.isManualOverride ? dto.calories.perServing : null,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

/** Dati del form → body di POST/PATCH /api/recipes. */
export function toRecipeInput(data: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>): RecipeInput {
  return {
    title: data.title,
    category: data.category,
    baseServings: data.servings,
    prepTimeMinutes: data.prepTimeMinutes,
    cookTimeMinutes: 0,
    tags: data.tags,
    mealPrepNotes: data.mealPrepNotes,
    imageUrl: data.imageUrl || null,
    // Niente `calories`: il server ricalcola e conserva stime/valori manuali
    // degli ingredienti rimasti identici.
    ingredients: data.ingredients.map(({ name, quantity, unit, aisle }) => ({ name, quantity, unit, aisle })),
    steps: data.steps,
    manualCaloriesPerServing: data.manualCaloriesPerServing ?? null,
  };
}

/** Settimana dell'API → pasti nel formato del planner (solo i 3 pasti mostrati dalla UI). */
export function toPlan(week: WeekDto | null): PlannedMeal[] {
  if (!week) return [];
  return week.slots
    .filter((s) => (UI_SLOTS as string[]).includes(s.mealType))
    .map((s) => ({
      id: s.id,
      day: s.day as DayOfWeek,
      slot: s.mealType as MealSlot,
      recipeId: s.recipe.id,
      servings: s.servings,
      note: s.notes ?? undefined,
      caloriesPerServing: s.calories.perServing,
      caloriesSource: s.calories.source,
    }));
}

export interface GroceryItem {
  key: string;
  name: string;
  /** null = "q.b.". */
  quantity: number | null;
  unit: string;
  aisle: string;
  checked: boolean;
  recipes: string[];
}

export function toGrocery(list: ShoppingListDto | null) {
  const aisles = list?.aisles ?? [];
  return {
    aisles: aisles.map((a) => ({ aisle: a.aisle, items: a.items as GroceryItem[] })),
    total: list?.totals.items ?? 0,
    checked: list?.totals.checked ?? 0,
  };
}
export type GroceryView = ReturnType<typeof toGrocery>;

/** Etichetta leggibile dell'origine kcal. */
export function caloriesLabel(source: string | undefined, coverage = 1): string {
  switch (source) {
    case 'calculated':
      return 'calcolate';
    case 'manual':
      return 'inserite a mano';
    case 'estimated':
      return coverage < 1 ? 'stima parziale' : 'stima';
    default:
      return 'non disponibili';
  }
}

export const formatKcal = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `${Math.round(n).toLocaleString('it-IT')} kcal`;
