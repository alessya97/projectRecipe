import React, { useState } from 'react';
import { CalendarCheck2, Check, CookingPot, Flame, Lightbulb, Loader2, X } from 'lucide-react';
import { formatKcal } from '../api/adapters';
import type { ChatAction } from '../api/client';

interface ChatActionCardProps {
  action: ChatAction;
  onApply: () => Promise<void>;
  onDismiss: () => Promise<void>;
  onOpenRecipe: (recipeId: string) => void;
  onGoToPlanner: () => void;
}

/**
 * Anteprima di un'azione proposta dall'assistente. Nulla viene modificato
 * finché l'utente non preme "Applica": il server riconvalida e applica in
 * una transazione.
 */
export function ChatActionCard({ action, onApply, onDismiss, onOpenRecipe, onGoToPlanner }: ChatActionCardProps) {
  const [busy, setBusy] = useState<'apply' | 'dismiss' | null>(null);

  const run = async (kind: 'apply' | 'dismiss') => {
    setBusy(kind);
    try {
      await (kind === 'apply' ? onApply() : onDismiss());
    } finally {
      setBusy(null);
    }
  };

  const { icon, title, applyLabel } = describe(action);

  return (
    <div
      className={`rounded-2xl border p-3.5 space-y-3 ${
        action.status === 'dismissed' ? 'bg-neutral-50 border-neutral-200/60 opacity-60' : 'bg-[#F4F4F2] border-neutral-200/70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="truncate">{title}</span>
          {action.type === 'suggest_ingredient_or_recipe_adjustment' && action.isExternalIdea && (
            <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
              idea esterna
            </span>
          )}
        </span>

        {action.status === 'applied' ? (
          action.type === 'suggest_ingredient_or_recipe_adjustment' ? (
            <span className="h-8 px-3.5 rounded-full bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Salvata
            </span>
          ) : (
            <button
              type="button"
              onClick={onGoToPlanner}
              className="h-8 px-3.5 rounded-full bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Applicato · Apri Planner</span>
            </button>
          )
        ) : action.status === 'dismissed' ? (
          <span className="text-[11px] font-medium text-neutral-500">Scartata</span>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => run('dismiss')}
              disabled={busy !== null}
              aria-label="Scarta proposta"
              className="h-8 w-8 rounded-full bg-white border border-neutral-200 text-neutral-500 hover:text-neutral-900 disabled:opacity-40 inline-flex items-center justify-center transition-colors"
            >
              {busy === 'dismiss' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => run('apply')}
              disabled={busy !== null}
              className="h-8 px-4 rounded-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {busy === 'apply' && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{applyLabel}</span>
            </button>
          </div>
        )}
      </div>

      <ActionBody action={action} onOpenRecipe={onOpenRecipe} />
    </div>
  );
}

function describe(action: ChatAction) {
  switch (action.type) {
    case 'apply_weekly_plan':
      return {
        icon: <CalendarCheck2 className="w-4 h-4 text-neutral-800 shrink-0" aria-hidden="true" />,
        title: `${action.replaceExisting ? 'Nuovo piano' : 'Proposta piano'} (${action.meals.length} pasti)`,
        applyLabel: 'Applica al Planner',
      };
    case 'update_plan_slot':
      return {
        icon: <CalendarCheck2 className="w-4 h-4 text-neutral-800 shrink-0" aria-hidden="true" />,
        title:
          action.operation === 'remove'
            ? `Rimuovi ${action.day} · ${action.mealType}`
            : `${action.day} · ${action.mealType}`,
        applyLabel: 'Applica',
      };
    case 'suggest_ingredient_or_recipe_adjustment':
      return action.target === 'new_recipe'
        ? {
            icon: <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />,
            title: `Nuova ricetta: ${action.recipeTitle}`,
            applyLabel: 'Salva nel Ricettario',
          }
        : {
            icon: <CookingPot className="w-4 h-4 text-neutral-800 shrink-0" aria-hidden="true" />,
            title: `Modifica "${action.recipeTitle}"`,
            applyLabel: 'Applica modifica',
          };
  }
}

function ActionBody({ action, onOpenRecipe }: { action: ChatAction; onOpenRecipe: (id: string) => void }) {
  if (action.type === 'apply_weekly_plan') {
    return (
      <div className="divide-y divide-neutral-200/60 bg-white rounded-xl border border-neutral-200/60">
        {action.meals.map((m, i) => (
          <div key={`${m.day}-${m.mealType}-${i}`} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-neutral-900 truncate">
                {m.day} · {m.mealType} — {m.recipeTitle}
              </p>
              <p className="text-[11px] text-neutral-500 truncate tabular-nums">
                {m.servings} porz.
                {m.caloriesPerServing != null && ` · ${formatKcal(m.caloriesPerServing)}/porz.`}
                {m.notes ? ` · ${m.notes}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenRecipe(m.recipeId)}
              className="text-[11px] font-semibold text-neutral-900 hover:underline shrink-0"
            >
              Apri ricetta
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (action.type === 'update_plan_slot') {
    if (action.operation === 'remove') {
      return <p className="text-xs text-neutral-600">Il pasto in questo slot verrà rimosso dal planner.</p>;
    }
    return (
      <div className="bg-white rounded-xl border border-neutral-200/60 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
        <div className="min-w-0">
          <p className="font-semibold text-neutral-900 truncate">{action.recipeTitle}</p>
          <p className="text-[11px] text-neutral-500 tabular-nums">
            {action.servings} porz.
            {action.caloriesPerServing != null && ` · ${formatKcal(action.caloriesPerServing)}/porz.`}
            {action.notes ? ` · ${action.notes}` : ''}
          </p>
        </div>
        {action.recipeId && (
          <button
            type="button"
            onClick={() => onOpenRecipe(action.recipeId!)}
            className="text-[11px] font-semibold text-neutral-900 hover:underline shrink-0"
          >
            Apri ricetta
          </button>
        )}
      </div>
    );
  }

  const { calories } = action;
  const delta =
    calories.perServingBefore != null && calories.perServingAfter != null
      ? Math.round(calories.perServingAfter - calories.perServingBefore)
      : null;

  return (
    <div className="space-y-2.5">
      <p className="text-xs text-neutral-700 leading-relaxed">{action.rationale}</p>

      {action.target === 'existing_recipe' && action.changes.length > 0 && (
        <ul className="bg-white rounded-xl border border-neutral-200/60 px-3.5 py-2.5 space-y-1 text-xs text-neutral-800">
          {action.changes.map((c, i) => (
            <li key={i}>• {c}</li>
          ))}
        </ul>
      )}

      {action.target === 'new_recipe' && action.draft && (
        <p className="text-[11px] text-neutral-500 tabular-nums">
          {action.draft.category} · {action.draft.prepTimeMinutes} min · {action.draft.baseServings} porz. ·{' '}
          {action.draft.ingredients.length} ingredienti
        </p>
      )}

      <p className="text-[11px] text-neutral-600 inline-flex items-center gap-1.5 tabular-nums">
        <Flame className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
        {action.target === 'existing_recipe' ? (
          <>
            {formatKcal(calories.perServingBefore)} → <strong className="text-neutral-900">{formatKcal(calories.perServingAfter)}</strong>
            /porz.
            {delta !== null && delta !== 0 && (
              <span className={delta < 0 ? 'text-emerald-700' : 'text-rose-700'}>
                ({delta > 0 ? '+' : '−'}
                {Math.abs(delta)})
              </span>
            )}
          </>
        ) : (
          <>{formatKcal(calories.perServingAfter)}/porz.</>
        )}
        <span className="text-neutral-400">
          · {calories.source === 'calculated' ? 'calcolate dal server' : 'stima'}
        </span>
      </p>
    </div>
  );
}
