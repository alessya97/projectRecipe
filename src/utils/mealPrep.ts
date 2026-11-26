import type {
  DayOfWeek,
  IngredientAisle,
  MealSlot,
  PlannedMeal,
  Recipe,
  RecipeCategory,
} from '../types';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
];

export const MEAL_SLOTS: MealSlot[] = ['Colazione', 'Pranzo', 'Cena'];

export const MEAL_SLOT_TIMES: Record<MealSlot, string> = {
  Colazione: '08:30',
  Pranzo: '13:00',
  Cena: '20:00',
};

export function getWeekDayDates(): { day: DayOfWeek; short: string; dateNum: number }[] {
  const now = new Date();
  const jsDay = now.getDay(); // 0=Sun..6=Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);

  return DAYS_OF_WEEK.map((day, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      day,
      short: day.slice(0, 3),
      dateNum: d.getDate(),
    };
  });
}

export const RECIPE_CATEGORIES: RecipeCategory[] = [
  'Primi',
  'Secondi',
  'Dolci',
  'Lievitati',
  'Colazione',
  'Contorni',
];

export const INGREDIENT_AISLES: IngredientAisle[] = [
  'Ortofrutta',
  'Latticini & Uova',
  'Pesce & Carne',
  'Dispensa',
  'Altro',
];

export const QUICK_TAG_SUGGESTIONS = [
  'Veloce < 20 min',
  'Meal Prep',
  'Batch Cooking',
  'Vegetariano',
  'Congelabile',
  'Alto Proteico',
  'Senza Cottura',
];

export function formatScaledQuantity(baseQty: number, baseServings: number, targetServings: number): string {
  const safeBase = baseServings > 0 ? baseServings : 1;
  const scaled = (baseQty * targetServings) / safeBase;
  if (Number.isInteger(scaled)) {
    return String(scaled);
  }
  const rounded = Math.round(scaled * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

export interface AggregatedGroceryItem {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  aisle: IngredientAisle;
  recipes: string[];
}

export function aggregateGroceryList(
  plan: PlannedMeal[],
  recipes: Recipe[],
): Record<IngredientAisle, AggregatedGroceryItem[]> {
  const map = new Map<string, AggregatedGroceryItem>();

  for (const meal of plan) {
    const recipe = recipes.find((r) => r.id === meal.recipeId);
    if (!recipe) continue;

    const factor = meal.servings / (recipe.servings > 0 ? recipe.servings : 1);

    for (const ing of recipe.ingredients) {
      const normalizedName = ing.name.trim().toLowerCase();
      const normalizedUnit = ing.unit.trim().toLowerCase();
      const key = `${normalizedName}__${normalizedUnit}`;
      const existing = map.get(key);
      const addedQty = ing.quantity * factor;

      if (existing) {
        existing.quantity += addedQty;
        if (!existing.recipes.includes(recipe.title)) {
          existing.recipes.push(recipe.title);
        }
      } else {
        map.set(key, {
          key,
          name: ing.name.trim(),
          quantity: addedQty,
          unit: ing.unit.trim(),
          aisle: ing.aisle || 'Altro',
          recipes: [recipe.title],
        });
      }
    }
  }

  const grouped: Record<IngredientAisle, AggregatedGroceryItem[]> = {
    Ortofrutta: [],
    'Latticini & Uova': [],
    'Pesce & Carne': [],
    Dispensa: [],
    Altro: [],
  };

  for (const item of map.values()) {
    const aisle = grouped[item.aisle] ? item.aisle : 'Altro';
    grouped[aisle].push(item);
  }

  for (const aisle of INGREDIENT_AISLES) {
    grouped[aisle].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  }

  return grouped;
}

export function formatAmount(qty: number): string {
  const rounded = Math.round(qty * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}
