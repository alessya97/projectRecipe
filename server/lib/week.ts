import { badRequest } from './errors';

/** Giorni in ordine ISO: l'indice è il `dayIndex` salvato nel DB. */
export const DAYS = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
] as const;
export type DayName = (typeof DAYS)[number];

export const MEAL_TYPES = ['Colazione', 'Pranzo', 'Cena', 'Snack', 'Prep'] as const;
export type MealTypeName = (typeof MEAL_TYPES)[number];

export const dayIndexOf = (day: DayName): number => DAYS.indexOf(day);
export const dayNameOf = (index: number): DayName => DAYS[index];

/** Formatta una data (UTC) come YYYY-MM-DD. */
export const toIsoDate = (d: Date): string => d.toISOString().slice(0, 10);

/** Lunedì della settimana che contiene `date` (calcolato in UTC). */
export function mondayOf(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const isoDow = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - (isoDow - 1));
  return d;
}

/**
 * Interpreta il parametro `:weekStart` delle route. Accetta `current` oppure
 * una data YYYY-MM-DD qualsiasi, normalizzata al lunedì della sua settimana.
 */
export function parseWeekParam(raw: string): Date {
  if (raw === 'current') return mondayOf(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw badRequest('weekStart deve essere "current" o una data nel formato YYYY-MM-DD.');
  }
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || toIsoDate(d) !== raw) {
    throw badRequest(`Data non valida: ${raw}.`);
  }
  return mondayOf(d);
}

export function dateOfDay(weekStart: Date, dayIndex: number): string {
  const d = new Date(weekStart);
  d.setUTCDate(d.getUTCDate() + dayIndex);
  return toIsoDate(d);
}
