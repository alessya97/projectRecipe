export type RecipeCategory =
  | 'Primi'
  | 'Secondi'
  | 'Dolci'
  | 'Lievitati'
  | 'Colazione'
  | 'Contorni';

export type IngredientAisle =
  | 'Ortofrutta'
  | 'Dispensa'
  | 'Latticini & Uova'
  | 'Pesce & Carne'
  | 'Altro';

export interface Ingredient {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisle: IngredientAisle;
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
}

export interface ProposedMealAction {
  day: DayOfWeek;
  slot: MealSlot;
  recipeId: string;
  recipeTitle: string;
  servings: number;
  note?: string;
}

export interface SuggestedRecipeDraft {
  title: string;
  category: RecipeCategory;
  prepTimeMinutes: number;
  servings: number;
  tags: string[];
  mealPrepNotes: string;
  ingredients: Omit<Ingredient, 'id'>[];
  steps: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  proposedMeals?: ProposedMealAction[];
  batchPrepTips?: string[];
  suggestedRecipe?: SuggestedRecipeDraft;
  applied?: boolean;
  savedSuggestion?: boolean;
}

export type ActiveTab = 'recipes' | 'ai' | 'planner' | 'grocery';

export interface BatchPrepGuide {
  summary: string;
  timeline: {
    phase: string;
    tasks: string[];
  }[];
  storageTips: string[];
}
