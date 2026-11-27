import { z } from 'zod';
import { normalizeIngredientUnit, QB_UNIT } from '../../../src/utils/units';

export const RECIPE_CATEGORIES = ['Primi', 'Secondi', 'Dolci', 'Lievitati', 'Colazione', 'Contorni', 'Snack', 'Altro'] as const;
export const INGREDIENT_AISLES = ['Ortofrutta', 'Latticini & Uova', 'Pesce & Carne', 'Dispensa', 'Surgelati', 'Altro'] as const;

const trimmed = (max: number) => z.string().trim().max(max);

/** Accetta solo path locali ("/src/assets/…") o URL http(s): niente javascript:, data:, ecc. */
const ImageUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (v) => (v.startsWith('/') && !v.startsWith('//')) || /^https?:\/\//i.test(v),
    'imageUrl deve essere un URL http(s) o un percorso che inizia con "/".',
  );

/**
 * Unità normalizzata ("QB", "quanto basta" → "q.b."; "pizzichi" → "pizzico").
 * Con "q.b." la quantità è sempre null: chi scrive la ricetta non la conosce.
 * Con tutte le altre unità la quantità è obbligatoria.
 */
export const IngredientFields = z.object({
  name: trimmed(120).min(1, 'Nome ingrediente obbligatorio.'),
  quantity: z.number().min(0, 'La quantità non può essere negativa.').max(100_000).nullable().optional(),
  unit: trimmed(24).default('pz').transform(normalizeIngredientUnit),
  aisle: z.enum(INGREDIENT_AISLES).default('Altro'),
  /** Kcal per la quantità indicata. Se presente è un override manuale. */
  calories: z.number().min(0).max(50_000).nullable().optional(),
});

export const IngredientInput = IngredientFields
  .superRefine((i, ctx) => {
    if (i.unit !== QB_UNIT && (i.quantity === null || i.quantity === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'Indica la quantità oppure usa "q.b.".' });
    }
  })
  .transform((i) => ({ ...i, quantity: i.unit === QB_UNIT ? null : (i.quantity as number) }));
export type IngredientInput = z.infer<typeof IngredientInput>;

const RecipeFields = z.object({
  title: trimmed(160).min(1, 'Il titolo è obbligatorio.'),
  description: trimmed(2000).nullable().optional(),
  category: z.enum(RECIPE_CATEGORIES),
  baseServings: z.number().int().min(1, 'Almeno 1 porzione.').max(100),
  prepTimeMinutes: z.number().int().min(0).max(1440).default(0),
  cookTimeMinutes: z.number().int().min(0).max(1440).default(0),
  tags: z
    .array(trimmed(40).min(1))
    .max(20)
    .default([])
    .transform((tags) => [...new Set(tags)]),
  mealPrepNotes: trimmed(4000).default(''),
  imageUrl: ImageUrl.nullable().optional(),
  ingredients: z.array(IngredientInput).min(1, 'Serve almeno un ingrediente.').max(100),
  steps: z.array(trimmed(2000).min(1)).max(100).default([]),
  /** Kcal per porzione impostate a mano: hanno priorità sul calcolo. null = rimuovi override. */
  manualCaloriesPerServing: z.number().min(0).max(10_000).nullable().optional(),
});

export const CreateRecipeInput = RecipeFields;
export type CreateRecipeInput = z.infer<typeof CreateRecipeInput>;

/** PATCH: tutti i campi opzionali; se `ingredients`/`steps` ci sono, sostituiscono la lista. */
export const UpdateRecipeInput = z
  .object({
    title: RecipeFields.shape.title,
    description: RecipeFields.shape.description,
    category: RecipeFields.shape.category,
    baseServings: RecipeFields.shape.baseServings,
    prepTimeMinutes: z.number().int().min(0).max(1440),
    cookTimeMinutes: z.number().int().min(0).max(1440),
    tags: z.array(trimmed(40).min(1)).max(20).transform((tags) => [...new Set(tags)]),
    mealPrepNotes: trimmed(4000),
    imageUrl: RecipeFields.shape.imageUrl,
    ingredients: RecipeFields.shape.ingredients,
    steps: z.array(trimmed(2000).min(1)).max(100),
    manualCaloriesPerServing: RecipeFields.shape.manualCaloriesPerServing,
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nessun campo da aggiornare.');
export type UpdateRecipeInput = z.infer<typeof UpdateRecipeInput>;

export const ListRecipesQuery = z.object({
  q: trimmed(100).optional(),
  category: z.enum(RECIPE_CATEGORIES).optional(),
  tag: trimmed(40).optional(),
  maxCaloriesPerServing: z.coerce.number().positive().optional(),
  sort: z.enum(['updatedAt', 'title', 'calories', 'prepTime']).default('updatedAt'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const ScaleQuery = z.object({
  servings: z.coerce.number().int().min(1).max(100),
});

export const IdParam = z.object({ id: z.uuid('ID non valido.') });
