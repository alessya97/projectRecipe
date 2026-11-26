import React, { useState } from 'react';
import {
  CalendarPlus,
  Check,
  Clock,
  Edit3,
  Flame,
  Minus,
  Plus,
  Snowflake,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { caloriesLabel, formatKcal } from '../api/adapters';
import type { DayOfWeek, MealSlot, Recipe } from '../types';
import { DAYS_OF_WEEK, MEAL_SLOTS, formatScaledQuantity } from '../utils/mealPrep';
import { RecipeImage } from './CategoryIcon';

interface RecipeDetailContentProps {
  recipe: Recipe;
  onEdit: (recipe: Recipe) => void;
  onDelete: (recipeId: string) => void;
  onAssignToPlanner: (
    day: DayOfWeek,
    slot: MealSlot,
    recipeId: string,
    servings: number,
  ) => void;
  compactHeader?: boolean;
}

export function RecipeDetailContent({
  recipe,
  onEdit,
  onDelete,
  onAssignToPlanner,
  compactHeader = false,
}: RecipeDetailContentProps) {
  const [servings, setServings] = useState<number>(recipe.servings);
  const kcal = recipe.calories;
  const factor = servings / (recipe.servings > 0 ? recipe.servings : 1);

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Lunedì');
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>('Pranzo');
  const [assignedFeedback, setAssignedFeedback] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Sync servings when switching selected recipe
  React.useEffect(() => {
    setServings(recipe.servings);
    setAssignedFeedback(false);
    setConfirmDelete(false);
  }, [recipe.id, recipe.servings]);

  const handleAssign = () => {
    onAssignToPlanner(selectedDay, selectedSlot, recipe.id, servings);
    setAssignedFeedback(true);
    window.setTimeout(() => setAssignedFeedback(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Header & Cover */}
      <div className={compactHeader ? 'space-y-4' : 'grid grid-cols-1 xl:grid-cols-[260px_1fr] gap-6 items-start'}>
        <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200/70 shrink-0">
          <RecipeImage
            src={recipe.imageUrl}
            alt={recipe.title}
            className="w-full h-full"
          />
        </div>

        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
                {recipe.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                  <span className="tabular-nums font-medium text-neutral-700">
                    {recipe.prepTimeMinutes} min
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                  <span className="font-medium text-neutral-700">{recipe.category}</span>
                </span>
                {kcal?.perServing != null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                      <span className="tabular-nums font-medium text-neutral-700">
                        {formatKcal(kcal.perServing)}/porz.
                      </span>
                    </span>
                  </>
                )}
                {recipe.tags.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-neutral-500">{recipe.tags.join(' · ')}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onEdit(recipe)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 inline-flex items-center gap-1.5 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Modifica</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Elimina ricetta"
                  className="min-h-[36px] min-w-[36px] px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-neutral-500 inline-flex items-center justify-center transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onDelete(recipe.id)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors"
                >
                  Conferma elimina
                </button>
              )}
            </div>
          </div>

          {/* Kcal: valore, origine e stima AI degli ingredienti mancanti */}
          {kcal && (
            <div className="rounded-xl bg-white border border-neutral-200/80 p-3.5 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <Flame className="w-4 h-4 text-rose-500 self-center" aria-hidden="true" />
                  <span className="text-lg font-bold tabular-nums text-neutral-900">
                    {formatKcal(kcal.perServing)}
                  </span>
                  <span className="text-xs text-neutral-500">a porzione</span>
                </div>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    kcal.source === 'calculated'
                      ? 'bg-emerald-50 text-emerald-800'
                      : kcal.source === 'manual'
                        ? 'bg-sky-50 text-sky-800'
                        : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {caloriesLabel(kcal.source, kcal.coverage)}
                </span>
              </div>
              {kcal.perServing != null && (
                <p className="text-xs text-neutral-500 tabular-nums">
                  {servings} porz. = {formatKcal(kcal.perServing * servings)}
                  {kcal.coverage < 1 && !kcal.isManualOverride && ' (valore minimo: mancano alcuni ingredienti)'}
                </p>
              )}
              {kcal.missingIngredients.length > 0 && !kcal.isManualOverride && (
                <p className="text-[11px] text-neutral-500 pt-1">
                  Senza dati: {kcal.missingIngredients.join(', ')}. Puoi inserire le kcal per porzione con{' '}
                  <button type="button" onClick={() => onEdit(recipe)} className="font-semibold text-neutral-800 hover:underline">
                    Modifica
                  </button>
                  .
                </p>
              )}
            </div>
          )}

          {/* Meal Prep Conservation Note */}
          {recipe.mealPrepNotes && (
            <div className="rounded-xl bg-[#F7F8FA] border border-neutral-200/70 p-3.5 flex items-start gap-2.5">
              <Snowflake className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-neutral-700 leading-relaxed">
                <span className="font-semibold text-neutral-900">Note Meal Prep: </span>
                {recipe.mealPrepNotes}
              </div>
            </div>
          )}

          {/* Quick Planner Assignment */}
          <div className="rounded-xl bg-[#F4F7FC] border border-[#DCE5F5] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900">
              <CalendarPlus className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
              <span>Aggiungi al piano settimanale</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Giorno della settimana"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value as DayOfWeek)}
                className="h-8 px-2.5 rounded-lg bg-white border border-neutral-200 text-xs font-medium text-neutral-800 focus:outline-none focus:border-neutral-400"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pasto"
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(e.target.value as MealSlot)}
                className="h-8 px-2.5 rounded-lg bg-white border border-neutral-200 text-xs font-medium text-neutral-800 focus:outline-none focus:border-neutral-400"
              >
                {MEAL_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleAssign}
                className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  assignedFeedback
                    ? 'bg-emerald-700 text-white'
                    : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                }`}
              >
                {assignedFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Aggiunto</span>
                  </>
                ) : (
                  <span>Applica</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-neutral-200/80" />

      {/* Ingredients + Steps 2-column grid */}
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6">
        {/* Ingredients with Portion Scaler */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-neutral-900">Ingredienti</h3>
            <div className="inline-flex items-center gap-1.5 bg-[#F5F6F8] border border-neutral-200 rounded-lg p-0.5">
              <button
                type="button"
                aria-label="Riduci porzioni"
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                className="w-7 h-7 rounded-md flex items-center justify-center text-neutral-700 hover:bg-white transition-colors"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-1.5 text-xs font-semibold text-neutral-900 tabular-nums inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-neutral-500" aria-hidden="true" />
                {servings}
              </span>
              <button
                type="button"
                aria-label="Aumenta porzioni"
                onClick={() => setServings((s) => Math.min(20, s + 1))}
                className="w-7 h-7 rounded-md flex items-center justify-center text-neutral-700 hover:bg-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <ul className="divide-y divide-neutral-100 border border-neutral-200/80 rounded-xl bg-white">
            {recipe.ingredients.map((ing) => (
              <li
                key={ing.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-neutral-800 font-medium min-w-0">
                  {ing.name}
                  {ing.calories != null && (
                    <span
                      className="block text-[10px] font-normal text-neutral-400 tabular-nums"
                      title={caloriesLabel(ing.caloriesSource)}
                    >
                      {Math.round(ing.calories * factor)} kcal{ing.caloriesSource === 'estimated' ? ' · stima' : ''}
                    </span>
                  )}
                </span>
                <span className="font-mono tabular-nums text-neutral-600 whitespace-nowrap shrink-0">
                  {formatScaledQuantity(ing.quantity, recipe.servings, servings)} {ing.unit}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Preparation Steps */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-neutral-900">Procedimento</h3>
          <ol className="space-y-3">
            {recipe.steps.map((step, index) => (
              <li key={index} className="flex items-start gap-3 text-sm text-neutral-700 leading-relaxed">
                <span className="w-6 h-6 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 text-xs font-mono font-semibold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
