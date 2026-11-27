import React, { useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  Minus,
  PenSquare,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatKcal, type GroceryView } from '../api/adapters';
import { api, ApiError, type MealPrepDto, type WeekDto } from '../api/client';
import type {
  DayOfWeek,
  MealSlot,
  PlannedMeal,
  Recipe,
} from '../types';
import {
  DAYS_OF_WEEK,
  MEAL_SLOTS,
  MEAL_SLOT_TIMES,
  getWeekDayDates,
} from '../utils/mealPrep';
import { formatIngredientAmount } from '../utils/units';
import { RecipeImage } from './CategoryIcon';

interface MealPlannerViewProps {
  mode: 'planner' | 'grocery';
  onSwitchMode: (mode: 'planner' | 'grocery') => void;
  recipes: Recipe[];
  plan: PlannedMeal[];
  /** Riepilogo kcal calcolato dal server (per giorno e settimana). */
  calories: WeekDto['calories'] | null;
  /** Lista della spesa aggregata dal server. */
  grocery: GroceryView;
  groceryLoading: boolean;
  onToggleGroceryItem: (key: string, checked: boolean) => void;
  onAssignMeal: (
    day: DayOfWeek,
    slot: MealSlot,
    recipeId: string,
    servings: number,
  ) => void;
  onUpdateMealServings: (mealId: string, servings: number) => void;
  onRemoveMeal: (mealId: string) => void;
  onClearPlan: () => void;
  onOpenRecipe: (recipe: Recipe) => void;
  onOpenAiTab: () => void;
  onOpenNewRecipe: () => void;
}

export function MealPlannerView({
  mode,
  onSwitchMode,
  recipes,
  plan,
  calories,
  grocery,
  groceryLoading,
  onToggleGroceryItem,
  onAssignMeal,
  onUpdateMealServings,
  onRemoveMeal,
  onClearPlan,
  onOpenRecipe,
  onOpenAiTab,
  onOpenNewRecipe,
}: MealPlannerViewProps) {
  const weekDays = useMemo(() => getWeekDayDates(), []);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Lunedì');
  const [plannerLayout, setPlannerLayout] = useState<'day' | 'week'>('day');
  const [pickerTarget, setPickerTarget] = useState<{
    day: DayOfWeek;
    slot: MealSlot;
  } | null>(null);
  const [batchGuide, setBatchGuide] = useState<MealPrepDto | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const totalGroceryItems = grocery.total;
  const dayCalories = (day: DayOfWeek) => calories?.days.find((d) => d.day === day) ?? null;
  const selectedDayCalories = dayCalories(selectedDay);

  const getMeal = (day: DayOfWeek, slot: MealSlot) =>
    plan.find((m) => m.day === day && m.slot === slot);

  const handleGenerateBatchPrep = async () => {
    if (plan.length === 0) return;
    setBatchLoading(true);
    setBatchError(null);
    try {
      // Guida calcolata dal server a partire da ricette, porzioni e giorni del planner.
      setBatchGuide(await api.planner.mealPrep('current'));
    } catch (err: unknown) {
      setBatchError(err instanceof ApiError ? err.message : 'Errore di rete durante la generazione.');
    } finally {
      setBatchLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F4F4F2] overflow-y-auto pb-20 lg:pb-8">
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-8 pt-5 sm:pt-6 pb-8 space-y-5 sm:space-y-6">
        {/* ==================== EDITORIAL HEADER — Matches attached Meal Planner screenshot ==================== */}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-neutral-500">
              LA TUA SETTIMANA
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-neutral-900 mt-0.5">
              Meal planner
            </h2>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-1 p-1 bg-white/80 border border-neutral-200/70 rounded-full">
              <button
                type="button"
                onClick={() => onSwitchMode('planner')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'planner'
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Plan ({plan.length})
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('grocery')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'grocery'
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Grocery List ({totalGroceryItems})
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenAiTab}
                aria-label="Pianifica con AI"
                title="Pianifica con AI"
                className="w-10 h-10 rounded-full bg-white border border-neutral-200/70 shadow-xs hover:bg-neutral-50 flex items-center justify-center text-neutral-800 transition-colors shrink-0"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenNewRecipe}
                aria-label="New Recipe"
                title="New Recipe"
                className="w-10 h-10 rounded-full bg-white border border-neutral-200/70 shadow-xs hover:bg-neutral-50 flex items-center justify-center text-neutral-800 transition-colors shrink-0"
              >
                <PenSquare className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {mode === 'planner' ? (
          <div className="space-y-5">
            {/* 7-Day Selector Strip — responsive across narrow mobile and desktop */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
              {weekDays.map(({ day, short, dateNum }) => {
                const isSelected = selectedDay === day && plannerLayout === 'day';
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      setSelectedDay(day);
                      setPlannerLayout('day');
                    }}
                    className={`min-h-[56px] sm:min-h-[64px] rounded-xl sm:rounded-2xl py-2 px-1 sm:px-3 flex flex-col items-center justify-center gap-0.5 transition-all ${
                      isSelected
                        ? 'bg-[#111827] text-white shadow-[0_8px_20px_rgba(17,24,39,0.16)]'
                        : 'bg-white text-neutral-900 border border-neutral-200/60 hover:border-neutral-300'
                    }`}
                  >
                    <span
                      className={`text-[10px] sm:text-[11px] font-medium ${
                        isSelected ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      {short}
                    </span>
                    <span className="text-sm sm:text-lg font-bold tabular-nums leading-tight">
                      {dateNum}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Secondary Layout Controls (Giorno focus vs Griglia 7 giorni + AI action) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hidden lg:flex items-center gap-1 p-1 bg-white/80 border border-neutral-200/70 rounded-full">
                <button
                  type="button"
                  onClick={() => setPlannerLayout('day')}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    plannerLayout === 'day'
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Vista {selectedDay}
                </button>
                <button
                  type="button"
                  onClick={() => setPlannerLayout('week')}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    plannerLayout === 'week'
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Tutta la settimana
                </button>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onOpenAiTab}
                  className="h-8 px-3.5 rounded-full bg-white border border-neutral-200/80 hover:bg-neutral-50 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Compila con AI</span>
                </button>
                {plan.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearPlan}
                    className="h-8 px-3 rounded-full text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
                  >
                    Svuota settimana
                  </button>
                )}
              </div>
            </div>

            {plannerLayout === 'day' ? (
              /* ==================== DAY SCHEDULE ROWS — Mobile-readable & faithful to screenshot ==================== */
              <div className="space-y-3.5">
                {selectedDayCalories && selectedDayCalories.mealsPlanned > 0 && (
                  <DayCaloriesSummary
                    day={selectedDay}
                    summary={selectedDayCalories}
                    dailyTarget={calories?.dailyTarget ?? null}
                    weekAverage={calories?.week.averagePerPlannedDay ?? null}
                  />
                )}
                {MEAL_SLOTS.map((slot) => {
                  const meal = getMeal(selectedDay, slot);
                  const recipe = meal
                    ? recipes.find((r) => r.id === meal.recipeId)
                    : undefined;
                  const slotTime = MEAL_SLOT_TIMES[slot];

                  if (!meal || !recipe) {
                    return (
                      <button
                        key={`${selectedDay}-${slot}`}
                        type="button"
                        onClick={() => setPickerTarget({ day: selectedDay, slot })}
                        className="w-full text-left rounded-2xl sm:rounded-3xl border border-dashed border-neutral-300 bg-[#F4F4F2]/70 hover:bg-white/80 p-4 sm:p-5 flex items-center justify-between gap-3 sm:gap-4 transition-colors"
                      >
                        <div className="flex items-start gap-3 sm:gap-6 min-w-0 flex-1">
                          <span className="hidden sm:inline-block font-mono text-xs text-neutral-400 tabular-nums pt-0.5 w-11 shrink-0">
                            {slotTime}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-neutral-500 flex items-center gap-1.5">
                              <span className="sm:hidden font-mono tabular-nums text-neutral-400">
                                {slotTime} ·
                              </span>
                              <span>{slot}</span>
                            </p>
                            <p className="text-base sm:text-lg font-bold text-neutral-900 mt-0.5 leading-snug">
                              Aggiungi una ricetta
                            </p>
                            <p className="text-xs text-neutral-500 mt-1">
                              Scegli dal ricettario o chiedi all’AI
                            </p>
                          </div>
                        </div>

                        <span className="w-11 h-11 rounded-full bg-white border border-neutral-200/80 shadow-xs flex items-center justify-center text-neutral-800 shrink-0">
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  }

                  return (
                    <div
                      key={`${selectedDay}-${slot}`}
                      className="rounded-2xl sm:rounded-3xl bg-white border border-neutral-200/60 p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3 sm:gap-4">
                        <div className="flex items-start gap-3 sm:gap-6 min-w-0 flex-1">
                          <span className="hidden sm:inline-block font-mono text-xs text-neutral-400 tabular-nums pt-0.5 w-11 shrink-0">
                            {slotTime}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                              <span className="sm:hidden font-mono tabular-nums text-neutral-400">
                                {slotTime} ·
                              </span>
                              <span className="font-medium">{slot}</span>
                              {meal.note && (
                                <span className="text-[11px] text-emerald-700 font-medium">
                                  · {meal.note}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenRecipe(recipe)}
                              className="w-full text-left block mt-1 group"
                            >
                              <h3 className="text-base sm:text-lg font-bold text-neutral-900 group-hover:underline leading-snug break-words">
                                {recipe.title}
                              </h3>
                            </button>

                            <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                              {recipe.prepTimeMinutes} min · {recipe.category}
                              {meal.caloriesPerServing != null && (
                                <>
                                  {' · '}
                                  <span className="text-neutral-700 font-medium">
                                    {formatKcal(meal.caloriesPerServing)}/porz.
                                  </span>
                                  {meal.caloriesSource === 'estimated' && ' (stima)'}
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenRecipe(recipe)}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-neutral-100 shrink-0 hover:opacity-90 transition-opacity"
                        >
                          <RecipeImage
                            src={recipe.imageUrl}
                            alt={recipe.title}
                            className="w-full h-full"
                          />
                        </button>
                      </div>

                      {/* Clean Action & Servings Bar — never squeezes the recipe title on mobile */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-neutral-100 sm:pl-[68px]">
                        <div className="inline-flex items-center gap-1.5 bg-[#F4F4F2] rounded-full px-2 py-0.5">
                          <button
                            type="button"
                            aria-label="Riduci porzioni"
                            onClick={() =>
                              onUpdateMealServings(meal.id, Math.max(1, meal.servings - 1))
                            }
                            className="w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-neutral-700 hover:bg-white transition-colors"
                          >
                            <Minus className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <span className="text-xs font-mono font-semibold tabular-nums text-neutral-900 px-1">
                            {meal.servings} porz.
                          </span>
                          <button
                            type="button"
                            aria-label="Aumenta porzioni"
                            onClick={() =>
                              onUpdateMealServings(meal.id, Math.min(16, meal.servings + 1))
                            }
                            className="w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-neutral-700 hover:bg-white transition-colors"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setPickerTarget({ day: selectedDay, slot })}
                            className="min-h-[32px] px-2 text-xs font-medium text-neutral-700 hover:text-neutral-900 underline-offset-2 hover:underline"
                          >
                            Cambia
                          </button>

                          <button
                            type="button"
                            aria-label="Rimuovi pasto"
                            onClick={() => onRemoveMeal(meal.id)}
                            className="min-h-[32px] min-w-[32px] rounded-full flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ==================== FULL 7-DAY OVERVIEW GRID (DESKTOP OPTIONAL) ==================== */
              <div className="grid grid-cols-7 gap-3 items-stretch">
                {DAYS_OF_WEEK.map((day) => (
                  <div
                    key={day}
                    className="bg-white rounded-2xl border border-neutral-200/70 p-3 flex flex-col gap-2.5 min-h-[340px]"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                      <span className="text-xs font-bold text-neutral-900">{day}</span>
                      <span className="text-[11px] font-mono tabular-nums text-neutral-400">
                        {dayCalories(day)?.caloriesPerPerson != null
                          ? `${Math.round(dayCalories(day)!.caloriesPerPerson!)} kcal`
                          : `${plan.filter((m) => m.day === day).length}/3`}
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col gap-2">
                      {MEAL_SLOTS.map((slot) => {
                        const meal = getMeal(day, slot);
                        const recipe = meal
                          ? recipes.find((r) => r.id === meal.recipeId)
                          : undefined;
                        if (!meal || !recipe) {
                          return (
                            <button
                              key={`${day}-${slot}`}
                              type="button"
                              onClick={() => setPickerTarget({ day, slot })}
                              className="flex-1 rounded-xl border border-dashed border-neutral-200 hover:border-neutral-400 p-2 flex flex-col items-center justify-center text-center transition-colors"
                            >
                              <span className="text-[10px] font-semibold text-neutral-400">
                                {slot}
                              </span>
                              <Plus className="w-3.5 h-3.5 text-neutral-500 mt-0.5" aria-hidden="true" />
                            </button>
                          );
                        }
                        return (
                          <div
                            key={`${day}-${slot}`}
                            className="flex-1 rounded-xl bg-[#F4F4F2] p-2 flex flex-col justify-between gap-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-semibold text-neutral-500">
                                {slot}
                              </span>
                              <button
                                type="button"
                                aria-label="Rimuovi"
                                onClick={() => onRemoveMeal(meal.id)}
                                className="text-neutral-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenRecipe(recipe)}
                              className="text-left"
                            >
                              <p className="text-xs font-bold text-neutral-900 line-clamp-2 hover:underline">
                                {recipe.title}
                              </p>
                              <p className="text-[10px] text-neutral-500 mt-0.5 inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-2.5 h-2.5 text-rose-500" aria-hidden="true" />
                                {recipe.prepTimeMinutes}m · {meal.servings}p
                              </p>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ==================== GROCERY & BATCH PREP VIEW ==================== */
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 items-start">
            <div className="bg-white rounded-3xl border border-neutral-200/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-neutral-900" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-neutral-900">
                    Grocery List
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-neutral-500">
                  {grocery.checked}/{totalGroceryItems} presi
                </span>
              </div>

              {groceryLoading ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-neutral-400" aria-label="Caricamento lista" />
                </div>
              ) : totalGroceryItems === 0 ? (
                <div className="py-10 text-center border border-dashed border-neutral-200 rounded-2xl">
                  <p className="text-sm font-medium text-neutral-700">
                    Nessun pasto pianificato per questa settimana
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Assegna delle ricette al planner o chiedi all’AI Chef di generare il piano.
                  </p>
                  <button
                    type="button"
                    onClick={() => onSwitchMode('planner')}
                    className="mt-4 px-4 py-2 rounded-full bg-neutral-900 text-white text-xs font-semibold"
                  >
                    Torna al Planner
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {grocery.aisles.map(({ aisle, items }) => {
                    return (
                      <div key={aisle} className="space-y-2">
                        <h4 className="text-xs font-semibold text-neutral-500">{aisle}</h4>
                        <div className="divide-y divide-neutral-100 border border-neutral-200/70 rounded-2xl overflow-hidden">
                          {items.map((item) => {
                            const checked = item.checked;
                            return (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => onToggleGroceryItem(item.key, !checked)}
                                className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                                  checked ? 'bg-neutral-50/80' : 'bg-white hover:bg-neutral-50'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                      checked
                                        ? 'bg-neutral-900 border-neutral-900 text-white'
                                        : 'border-neutral-300 bg-white'
                                    }`}
                                  >
                                    {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                                  </span>
                                  <div className="min-w-0">
                                    <p
                                      className={`text-xs font-medium truncate ${
                                        checked
                                          ? 'line-through text-neutral-400'
                                          : 'text-neutral-900'
                                      }`}
                                    >
                                      {item.name}
                                    </p>
                                    <p className="text-[11px] text-neutral-400 truncate">
                                      {item.recipes.join(', ')}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`text-xs font-mono tabular-nums shrink-0 ${
                                    checked
                                      ? 'text-neutral-400'
                                      : 'text-neutral-800 font-medium'
                                  }`}
                                >
                                  {formatIngredientAmount(item.quantity, item.unit)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-neutral-200/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-neutral-900" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-neutral-900">
                    Guida Batch Cooking
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={plan.length === 0 || batchLoading}
                  onClick={handleGenerateBatchPrep}
                  className="h-8 px-3.5 rounded-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {batchLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Elaborazione...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{batchGuide ? 'Rigenera guida' : 'Genera piano prep'}</span>
                    </>
                  )}
                </button>
              </div>

              {batchError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                  {batchError}
                </div>
              )}

              {!batchGuide && !batchLoading && (
                <div className="rounded-2xl bg-[#F4F4F2] p-4 text-xs text-neutral-600 leading-relaxed">
                  Premi <strong>Genera piano prep</strong> per ottenere una sequenza ottimizzata di cotture anticipate e consigli di conservazione calcolati sui pasti in calendario.
                </div>
              )}

              {batchGuide && (
                <div className="space-y-4">
                  <p className="text-xs text-neutral-700 leading-relaxed">
                    {batchGuide.summary}
                    {batchGuide.estimatedPrepSessionMinutes > 0 &&
                      ` Sessione di prep stimata: ~${batchGuide.estimatedPrepSessionMinutes} min.`}
                  </p>

                  <div className="space-y-3">
                    {batchGuide.timeline.map((block, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl bg-[#F4F4F2] p-3.5 space-y-2"
                      >
                        <h4 className="text-xs font-bold text-neutral-900">{block.phase}</h4>
                        <ul className="space-y-1.5">
                          {block.tasks.map((t, i) => (
                            <li key={i} className="text-xs text-neutral-700 flex items-start gap-2">
                              <span className="text-neutral-400 font-mono tabular-nums">·</span>
                              <span>{t}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {batchGuide.storageTips.length > 0 && (
                    <div className="border-t border-neutral-100 pt-3 space-y-1.5">
                      <h4 className="text-xs font-semibold text-neutral-700">
                        Conservazione
                      </h4>
                      <ul className="space-y-1">
                        {batchGuide.storageTips.map((tip, idx) => (
                          <li key={idx} className="text-xs text-neutral-600">
                            • {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Recipe Picker Modal */}
      <AnimatePresence>
        {pickerTarget && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Seleziona ricetta"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPickerTarget(null)}
              className="fixed inset-0 bg-neutral-950/40 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 w-full sm:max-w-md max-h-[80vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-neutral-200 flex flex-col overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">
                    {pickerTarget.day} · {pickerTarget.slot}
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    Scegli dal tuo ricettario personale
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerTarget(null)}
                  className="min-h-[40px] min-w-[40px] rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="overflow-y-auto p-3 space-y-2">
                {recipes.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onAssignMeal(pickerTarget.day, pickerTarget.slot, r.id, r.servings);
                      setPickerTarget(null);
                    }}
                    className="w-full p-2.5 rounded-2xl border border-neutral-200/80 hover:border-neutral-900 hover:bg-neutral-50 flex items-center gap-3 text-left transition-colors"
                  >
                    <div className="w-12 h-10 rounded-xl overflow-hidden bg-neutral-100 shrink-0">
                      <RecipeImage src={r.imageUrl} alt={r.title} className="w-full h-full" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-neutral-900 truncate">{r.title}</p>
                      <p className="text-[11px] text-neutral-500 tabular-nums">
                        {r.prepTimeMinutes} min · {r.servings} porz. · {r.category}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DayCaloriesSummary({
  day,
  summary,
  dailyTarget,
  weekAverage,
}: {
  day: DayOfWeek;
  summary: WeekDto['calories']['days'][number];
  dailyTarget: number | null;
  weekAverage: number | null;
}) {
  const perPerson = summary.caloriesPerPerson ?? 0;
  const ratio = dailyTarget ? Math.min(1, perPerson / dailyTarget) : 0;
  const delta = summary.deltaFromTarget;

  return (
    <div className="rounded-2xl sm:rounded-3xl bg-white border border-neutral-200/60 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <Flame className="w-4 h-4 text-rose-500 self-center" aria-hidden="true" />
          <span className="text-xl font-bold tabular-nums text-neutral-900">{formatKcal(perPerson)}</span>
          <span className="text-xs text-neutral-500">a persona · {day}</span>
        </div>
        {dailyTarget !== null && delta !== null && (
          <span
            className={`text-xs font-medium tabular-nums ${Math.abs(delta) <= dailyTarget * 0.1 ? 'text-emerald-700' : 'text-neutral-600'}`}
          >
            {delta > 0 ? '+' : '−'}
            {Math.abs(Math.round(delta))} kcal rispetto al target ({dailyTarget})
          </span>
        )}
      </div>
      {dailyTarget !== null && (
        <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden" aria-hidden="true">
          <div className="h-full rounded-full bg-neutral-900 transition-[width] duration-300" style={{ width: `${ratio * 100}%` }} />
        </div>
      )}
      <p className="text-[11px] text-neutral-500 tabular-nums">
        {(['Colazione', 'Pranzo', 'Cena', 'Snack'] as const)
          .filter((m) => summary.byMealType[m] != null)
          .map((m) => `${m} ${Math.round(summary.byMealType[m]!)}`)
          .join(' · ')}
        {weekAverage !== null && ` · media settimana ${Math.round(weekAverage)} kcal/giorno`}
        {summary.hasEstimates && ' · include stime'}
        {summary.slotsWithoutCalories > 0 && ` · ${summary.slotsWithoutCalories} pasti senza dati`}
      </p>
    </div>
  );
}
