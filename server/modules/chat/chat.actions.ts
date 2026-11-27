import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DAYS, MEAL_TYPES } from '../../lib/week';
import { formatIngredientAmount } from '../../../src/utils/units';
import { normalizeText, summarizeRecipeCalories } from '../nutrition/calories';
import { CreateRecipeInput, IngredientInput, INGREDIENT_AISLES } from '../recipes/recipe.schemas';
import { computeIngredientRows, type RecipeWithRelations } from '../recipes/recipe.service';

// ===========================================================================
// 1. Proposta dell’assistente (prodotta dal motore locale, poi validata)
// ===========================================================================

const Day = z.enum(DAYS);
const MealType = z.enum(MEAL_TYPES);

const AiMeal = z.object({
  day: Day,
  mealType: MealType,
  recipeId: z.string(),
  servings: z.number().int().min(1).max(50),
  notes: z.string().max(300).optional(),
});

export const ProposalSchema = z.object({
  reply: z.string().min(1).max(6000).describe('Risposta conversazionale in italiano.'),
  weeklyPlan: z
    .object({
      replaceExisting: z.boolean().describe('true solo se l’utente chiede di rifare da zero la settimana.'),
      meals: z.array(AiMeal).max(35),
    })
    .optional()
    .describe('Solo per proporre più pasti insieme. Usa esclusivamente recipeId del catalogo.'),
  slotUpdates: z
    .array(
      z.object({
        day: Day,
        mealType: MealType,
        operation: z.enum(['set', 'remove']),
        recipeId: z.string().optional(),
        servings: z.number().int().min(1).max(50).optional(),
        notes: z.string().max(300).optional(),
      }),
    )
    .max(10)
    .optional()
    .describe('Modifiche puntuali a singoli slot del planner.'),
  recipeAdjustments: z
    .array(
      z.object({
        recipeId: z.string(),
        rationale: z.string().max(500),
        changes: z
          .array(
            z.object({
              op: z.enum(['add', 'remove', 'replace']),
              ingredientName: z.string().max(120).optional().describe('Ingrediente esistente (remove/replace).'),
              newName: z.string().max(120).optional(),
              quantity: z.number().min(0).max(100000).optional(),
              unit: z.string().max(24).optional(),
              aisle: z.enum(INGREDIENT_AISLES).optional(),
            }),
          )
          .min(1)
          .max(10),
      }),
    )
    .max(3)
    .optional()
    .describe(
      'Sostituzioni/aggiunte di ingredienti a ricette del catalogo, usando SOLO ingredienti già presenti in qualche ricetta del catalogo.',
    ),
  batchPrepTips: z.array(z.string().max(300)).max(8).optional(),
});
export type Proposal = z.infer<typeof ProposalSchema>;

// ===========================================================================
// 2. Azioni salvate nel messaggio e restituite al frontend (contratto API)
// ===========================================================================

const ActionStatus = z.enum(['pending', 'applied', 'dismissed']);
const ActionBase = z.object({
  id: z.uuid(),
  status: ActionStatus,
  appliedAt: z.string().nullable(),
});

// Stessa validazione e normalizzazione (q.b., pizzico) degli ingredienti del form.
const ProposedIngredient = IngredientInput;

const CaloriesPreview = z.object({
  perServingBefore: z.number().nullable(),
  perServingAfter: z.number().nullable(),
  source: z.enum(['calculated', 'estimated', 'manual', 'unknown']),
});

export const ApplyWeeklyPlanAction = ActionBase.extend({
  type: z.literal('apply_weekly_plan'),
  weekStart: z.string(),
  replaceExisting: z.boolean(),
  meals: z.array(
    z.object({
      day: Day,
      mealType: MealType,
      recipeId: z.uuid(),
      recipeTitle: z.string(),
      servings: z.number().int(),
      notes: z.string().nullable(),
      caloriesPerServing: z.number().nullable(),
    }),
  ),
});

export const UpdatePlanSlotAction = ActionBase.extend({
  type: z.literal('update_plan_slot'),
  weekStart: z.string(),
  day: Day,
  mealType: MealType,
  operation: z.enum(['set', 'remove']),
  recipeId: z.uuid().nullable(),
  recipeTitle: z.string().nullable(),
  servings: z.number().int().nullable(),
  notes: z.string().nullable(),
  caloriesPerServing: z.number().nullable(),
});

export const SuggestAdjustmentAction = ActionBase.extend({
  type: z.literal('suggest_ingredient_or_recipe_adjustment'),
  target: z.enum(['existing_recipe', 'new_recipe']),
  rationale: z.string(),
  /** true = idea esterna al ricettario (mai spacciata per ricetta esistente). */
  isExternalIdea: z.boolean(),
  recipeId: z.uuid().nullable(),
  recipeTitle: z.string(),
  /** Per existing_recipe: versione della ricetta su cui è calcolata la proposta. */
  basedOnUpdatedAt: z.string().nullable(),
  changes: z.array(z.string()),
  proposedIngredients: z.array(ProposedIngredient).nullable(),
  draft: CreateRecipeInput.nullable(),
  calories: CaloriesPreview,
});

export const ChatAction = z.discriminatedUnion('type', [
  ApplyWeeklyPlanAction,
  UpdatePlanSlotAction,
  SuggestAdjustmentAction,
]);
export type ChatAction = z.infer<typeof ChatAction>;
export const ChatActions = z.array(ChatAction);

// ===========================================================================
// 3. Dalla risposta AI alle azioni: validazione semantica e proprietà
// ===========================================================================

interface BuildContext {
  weekStart: string;
  recipes: RecipeWithRelations[];
}

const pending = () => ({ id: randomUUID(), status: 'pending' as const, appliedAt: null });

function previewCalories(
  ingredients: z.infer<typeof IngredientInput>[],
  baseServings: number,
  previous: RecipeWithRelations['ingredients'] = [],
) {
  const rows = computeIngredientRows(ingredients, previous);
  return { rows, summary: summarizeRecipeCalories(rows, baseServings, null) };
}

/**
 * Converte la risposta AI in azioni sicure. Ogni elemento che non supera i
 * controlli viene scartato e annotato in `warnings` (mai applicato):
 * - recipeId inesistenti o di altri utenti
 * - ingredienti da rimuovere/sostituire non presenti nella ricetta
 * - ingredienti da aggiungere/sostituire che non compaiono in nessuna ricetta del catalogo
 */
export function buildActions(ai: Proposal, ctx: BuildContext): { actions: ChatAction[]; warnings: string[] } {
  const byId = new Map(ctx.recipes.map((r) => [r.id, r]));
  // L'assistente lavora solo sul ricettario: in aggiunte/sostituzioni sono
  // ammessi esclusivamente ingredienti già usati in qualche ricetta dell'utente.
  const catalogIngredients = new Set(ctx.recipes.flatMap((r) => r.ingredients.map((i) => normalizeText(i.name))));
  const actions: ChatAction[] = [];
  const warnings: string[] = [];

  // --- Piano settimanale ---------------------------------------------------
  if (ai.weeklyPlan?.meals.length) {
    const seen = new Set<string>();
    const meals = ai.weeklyPlan.meals.flatMap((m) => {
      const recipe = byId.get(m.recipeId);
      const slotKey = `${m.day}|${m.mealType}`;
      if (!recipe) {
        warnings.push(`Scartato ${m.day} ${m.mealType}: ricetta non presente nel ricettario.`);
        return [];
      }
      if (seen.has(slotKey)) {
        warnings.push(`Scartato duplicato per ${m.day} ${m.mealType}.`);
        return [];
      }
      seen.add(slotKey);
      return [
        {
          day: m.day,
          mealType: m.mealType,
          recipeId: recipe.id,
          recipeTitle: recipe.title, // titolo dal DB, non dall'AI
          servings: m.servings,
          notes: m.notes?.trim() || null,
          caloriesPerServing: recipe.caloriesPerServing,
        },
      ];
    });
    if (meals.length) {
      actions.push({
        ...pending(),
        type: 'apply_weekly_plan',
        weekStart: ctx.weekStart,
        replaceExisting: ai.weeklyPlan.replaceExisting,
        meals,
      });
    }
  }

  // --- Singoli slot ----------------------------------------------------------
  for (const u of ai.slotUpdates ?? []) {
    if (u.operation === 'remove') {
      actions.push({
        ...pending(),
        type: 'update_plan_slot',
        weekStart: ctx.weekStart,
        day: u.day,
        mealType: u.mealType,
        operation: 'remove',
        recipeId: null,
        recipeTitle: null,
        servings: null,
        notes: null,
        caloriesPerServing: null,
      });
      continue;
    }
    const recipe = u.recipeId ? byId.get(u.recipeId) : undefined;
    if (!recipe) {
      warnings.push(`Scartata modifica di ${u.day} ${u.mealType}: ricetta non presente nel ricettario.`);
      continue;
    }
    actions.push({
      ...pending(),
      type: 'update_plan_slot',
      weekStart: ctx.weekStart,
      day: u.day,
      mealType: u.mealType,
      operation: 'set',
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      servings: u.servings ?? recipe.baseServings,
      notes: u.notes?.trim() || null,
      caloriesPerServing: recipe.caloriesPerServing,
    });
  }

  // --- Modifiche a ricette esistenti ---------------------------------------
  for (const adj of ai.recipeAdjustments ?? []) {
    const recipe = byId.get(adj.recipeId);
    if (!recipe) {
      warnings.push('Scartato un suggerimento su una ricetta non presente nel ricettario.');
      continue;
    }
    let ingredients: z.infer<typeof IngredientInput>[] = recipe.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      aisle: i.aisle as z.infer<typeof IngredientInput>['aisle'],
      calories: i.caloriesSource === 'manual' ? i.calories : undefined,
    }));
    const applied: string[] = [];

    for (const c of adj.changes) {
      const idx = c.ingredientName
        ? ingredients.findIndex((i) => normalizeText(i.name) === normalizeText(c.ingredientName!))
        : -1;

      if (c.op === 'remove') {
        if (idx < 0) {
          warnings.push(`"${recipe.title}": ingrediente "${c.ingredientName}" non trovato, rimozione ignorata.`);
          continue;
        }
        applied.push(`Rimuovi ${ingredients[idx].name}`);
        ingredients = ingredients.filter((_, i) => i !== idx);
        continue;
      }

      const parsed = IngredientInput.safeParse({
        name: c.newName ?? c.ingredientName,
        quantity: c.quantity ?? (idx >= 0 ? ingredients[idx].quantity : undefined),
        unit: c.unit ?? (idx >= 0 ? ingredients[idx].unit : undefined),
        aisle: c.aisle ?? (idx >= 0 ? ingredients[idx].aisle : 'Altro'),
      });
      if (!parsed.success) {
        warnings.push(`"${recipe.title}": modifica incompleta (${c.op}) ignorata.`);
        continue;
      }
      if (!catalogIngredients.has(normalizeText(parsed.data.name))) {
        warnings.push(`"${recipe.title}": "${parsed.data.name}" non è un ingrediente del tuo ricettario, modifica ignorata.`);
        continue;
      }
      if (c.op === 'add') {
        ingredients.push(parsed.data);
        applied.push(`Aggiungi ${formatIngredientAmount(parsed.data.quantity, parsed.data.unit)} ${parsed.data.name}`);
      } else if (idx < 0) {
        warnings.push(`"${recipe.title}": ingrediente "${c.ingredientName}" non trovato, sostituzione ignorata.`);
      } else {
        applied.push(
          `Sostituisci ${ingredients[idx].name} con ${formatIngredientAmount(parsed.data.quantity, parsed.data.unit)} ${parsed.data.name}`,
        );
        ingredients[idx] = parsed.data;
      }
    }

    if (!applied.length || !ingredients.length) continue;
    const { summary } = previewCalories(ingredients, recipe.baseServings, recipe.ingredients);
    actions.push({
      ...pending(),
      type: 'suggest_ingredient_or_recipe_adjustment',
      target: 'existing_recipe',
      rationale: adj.rationale,
      isExternalIdea: false,
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      basedOnUpdatedAt: recipe.updatedAt.toISOString(),
      changes: applied,
      proposedIngredients: ingredients,
      draft: null,
      calories: {
        perServingBefore: recipe.caloriesPerServing,
        perServingAfter: summary.caloriesPerServing,
        source: summary.caloriesSource,
      },
    });
  }

  return { actions, warnings };
}
