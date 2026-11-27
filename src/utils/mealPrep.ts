import type { DayOfWeek, IngredientAisle, MealSlot, RecipeCategory } from '../types';
import { formatIngredientAmount } from './units';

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
  'Surgelati',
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

/** Quantità + unità scalate sulle porzioni: "300 g", "2 pizzichi", "q.b.". */
export function formatScaledAmount(
  baseQty: number | null,
  unit: string,
  baseServings: number,
  targetServings: number,
): string {
  const safeBase = baseServings > 0 ? baseServings : 1;
  const scaled = baseQty === null ? null : (baseQty * targetServings) / safeBase;
  return formatIngredientAmount(scaled, unit);
}
