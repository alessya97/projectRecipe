export type RecipeCategory =
  | 'Primi'
  | 'Secondi'
  | 'Dolci'
  | 'Lievitati'
  | 'Colazione'
  | 'Contorni'
  | 'Snack'
  | 'Altro';

export type IngredientAisle =
  | 'Ortofrutta'
  | 'Dispensa'
  | 'Latticini & Uova'
  | 'Pesce & Carne'
  | 'Surgelati'
  | 'Altro';

export type CaloriesSource = 'calculated' | 'estimated' | 'manual' | 'unknown';

export interface Ingredient {
  id: string;
  name: string;
  /** null = "q.b." (quanto basta): quantità non indicata. */
  quantity: number | null;
  unit: string;
  aisle: IngredientAisle;
  /** kcal per la quantità indicata (porzioni base), calcolate dal server. */
  calories?: number | null;
  caloriesSource?: CaloriesSource;
}

/** Riepilogo kcal calcolato dal backend. */
export interface RecipeCalories {
  perServing: number | null;
  total: number | null;
  source: CaloriesSource;
  /** 1 = tutti gli ingredienti hanno kcal note; < 1 ⇒ valore per difetto. */
  coverage: number;
  isManualOverride: boolean;
  missingIngredients: string[];
}

export interface Recipe {
  id: string;
  title: string;
  category: RecipeCategory;
  prepTimeMinutes: number;
  servings: number;
  imageUrl: string;
  tags: string[];
  mealPrepNotes: string;
  ingredients: Ingredient[];
  steps: string[];
  calories?: RecipeCalories;
  /** Override manuale delle kcal per porzione (null = calcolo automatico). */
  manualCaloriesPerServing?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type DayOfWeek =
  | 'Lunedì'
  | 'Martedì'
  | 'Mercoledì'
  | 'Giovedì'
  | 'Venerdì'
  | 'Sabato'
  | 'Domenica';

export type MealSlot = 'Colazione' | 'Pranzo' | 'Cena';

export interface PlannedMeal {
  id: string;
  day: DayOfWeek;
  slot: MealSlot;
  recipeId: string;
  servings: number;
  note?: string;
  caloriesPerServing?: number | null;
  caloriesSource?: CaloriesSource;
}

export type ActiveTab = 'recipes' | 'ai' | 'planner' | 'grocery';
