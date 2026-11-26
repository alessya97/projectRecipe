import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CURATED_RECIPE_IMAGES } from '../data/initialRecipes';
import type { Ingredient, IngredientAisle, Recipe, RecipeCategory } from '../types';
import {
  INGREDIENT_AISLES,
  QUICK_TAG_SUGGESTIONS,
  RECIPE_CATEGORIES,
} from '../utils/mealPrep';
import { RecipeImage } from './CategoryIcon';

interface RecipeFormModalProps {
  isOpen: boolean;
  editingRecipe: Recipe | null;
  onClose: () => void;
  /** Rifiuta con un errore se il server non accetta i dati: il form resta aperto e lo mostra. */
  onSave: (recipeData: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
}

const emptyIngredient = (): Ingredient => ({
  id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: '',
  quantity: 100,
  unit: 'g',
  aisle: 'Dispensa',
});

export function RecipeFormModal({
  isOpen,
  editingRecipe,
  onClose,
  onSave,
}: RecipeFormModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RecipeCategory>('Primi');
  const [prepTimeMinutes, setPrepTimeMinutes] = useState(20);
  const [servings, setServings] = useState(2);
  const [imageUrl, setImageUrl] = useState(CURATED_RECIPE_IMAGES[0].url);
  const [mealPrepNotes, setMealPrepNotes] = useState('');
  const [tags, setTags] = useState<string[]>(['Meal Prep']);
  const [ingredients, setIngredients] = useState<Ingredient[]>([emptyIngredient()]);
  const [steps, setSteps] = useState<string[]>(['']);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Stringa vuota = kcal calcolate automaticamente dal server. */
  const [manualKcal, setManualKcal] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingRecipe) {
      setTitle(editingRecipe.title);
      setCategory(editingRecipe.category);
      setPrepTimeMinutes(editingRecipe.prepTimeMinutes);
      setServings(editingRecipe.servings);
      setImageUrl(editingRecipe.imageUrl || CURATED_RECIPE_IMAGES[0].url);
      setMealPrepNotes(editingRecipe.mealPrepNotes);
      setTags(editingRecipe.tags);
      setIngredients(
        editingRecipe.ingredients.length > 0 ? editingRecipe.ingredients : [emptyIngredient()],
      );
      setSteps(editingRecipe.steps.length > 0 ? editingRecipe.steps : ['']);
      setManualKcal(
        editingRecipe.manualCaloriesPerServing != null ? String(Math.round(editingRecipe.manualCaloriesPerServing)) : '',
      );
    } else {
      setTitle('');
      setCategory('Primi');
      setPrepTimeMinutes(25);
      setServings(2);
      setImageUrl(CURATED_RECIPE_IMAGES[1].url);
      setMealPrepNotes('');
      setTags(['Meal Prep']);
      setIngredients([emptyIngredient()]);
      setSteps(['']);
      setManualKcal('');
    }
  }, [isOpen, editingRecipe]);

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Inserisci il nome del piatto.');
      return;
    }

    const validIngredients = ingredients
      .map((i) => ({ ...i, name: i.name.trim(), unit: i.unit.trim() || 'pz' }))
      .filter((i) => i.name.length > 0);

    if (validIngredients.length === 0) {
      setError('Aggiungi almeno un ingrediente valido.');
      return;
    }

    const validSteps = steps.map((s) => s.trim()).filter((s) => s.length > 0);
    if (validSteps.length === 0) {
      setError('Inserisci almeno un passaggio di preparazione.');
      return;
    }

    const kcal = manualKcal.trim() === '' ? null : Number(manualKcal);
    if (kcal !== null && (!Number.isFinite(kcal) || kcal < 0)) {
      setError('Le kcal per porzione devono essere un numero positivo.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
      {
        title: cleanTitle,
        category,
        prepTimeMinutes: Math.max(1, Number(prepTimeMinutes) || 15),
        servings: Math.max(1, Number(servings) || 2),
        imageUrl: imageUrl.trim() || CURATED_RECIPE_IMAGES[0].url,
        tags,
        mealPrepNotes: mealPrepNotes.trim(),
        ingredients: validIngredients,
        steps: validSteps,
        manualCaloriesPerServing: kcal,
      },
      editingRecipe?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Salvataggio non riuscito. Riprova.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingRecipe ? 'Modifica ricetta' : 'Nuova ricetta'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-950/40 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-2xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-neutral-200 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 shrink-0">
              <h2 className="text-base font-bold text-neutral-900">
                {editingRecipe ? 'Modifica ricetta' : 'Nuova ricetta'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi modulo"
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              {/* Base Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Nome del piatto
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Es. Pasta al ragù di lenticchie"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RecipeCategory)}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm text-neutral-900 bg-white focus:outline-none focus:border-neutral-900"
                  >
                    {RECIPE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Tempo (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={prepTimeMinutes}
                      onChange={(e) => setPrepTimeMinutes(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm font-mono tabular-nums text-neutral-900 focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Porzioni base
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={servings}
                      onChange={(e) => setServings(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm font-mono tabular-nums text-neutral-900 focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div className="col-span-full">
                    <label htmlFor="manual-kcal" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Kcal per porzione <span className="font-normal text-neutral-400">(facoltativo)</span>
                    </label>
                    <input
                      id="manual-kcal"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      placeholder="Calcolate dagli ingredienti"
                      value={manualKcal}
                      onChange={(e) => setManualKcal(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm font-mono tabular-nums text-neutral-900 placeholder:font-sans placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                    />
                    <p className="mt-1 text-[11px] text-neutral-500">
                      Lascia vuoto per il calcolo automatico. Un valore qui sostituisce il calcolo.
                    </p>
                  </div>
                </div>
              </div>

              {/* Cover Image Selection */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-2">
                  Copertina piatto
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-2.5">
                  {CURATED_RECIPE_IMAGES.map((img) => {
                    const selected = imageUrl === img.url;
                    return (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => setImageUrl(img.url)}
                        title={img.label}
                        className={`aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all ${
                          selected
                            ? 'border-neutral-900 ring-2 ring-neutral-900/20'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        <RecipeImage src={img.url} alt={img.label} className="w-full h-full" />
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Oppure incolla il percorso/URL di un’immagine"
                  className="w-full h-9 px-3 rounded-lg border border-neutral-200 text-xs text-neutral-700 focus:outline-none focus:border-neutral-900"
                />
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-2">
                  Tag rapidi
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TAG_SUGGESTIONS.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-neutral-900 border-neutral-900 text-white'
                            : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Meal Prep Notes */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Note Meal Prep & Conservazione
                </label>
                <textarea
                  rows={2}
                  value={mealPrepNotes}
                  onChange={(e) => setMealPrepNotes(e.target.value)}
                  placeholder="Es. Si conserva 3 giorni in frigo in contenitore ermetico. Ottimo da congelare."
                  className="w-full p-3 rounded-xl border border-neutral-200 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
                />
              </div>

              {/* Ingredients */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-neutral-700">
                    Ingredienti
                  </label>
                  <button
                    type="button"
                    onClick={() => setIngredients((prev) => [...prev, emptyIngredient()])}
                    className="text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Aggiungi ingrediente
                  </button>
                </div>

                <div className="space-y-2">
                  {ingredients.map((ing, idx) => (
                    <div key={ing.id} className="grid grid-cols-[1fr_76px_64px_110px_32px] gap-2 items-center">
                      <input
                        type="text"
                        value={ing.name}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Ingrediente"
                        className="h-9 px-2.5 rounded-lg border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                      />
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={ing.quantity}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, quantity: Number(e.target.value) } : item,
                            ),
                          )
                        }
                        className="h-9 px-2 rounded-lg border border-neutral-200 text-xs font-mono tabular-nums text-neutral-900 focus:outline-none focus:border-neutral-900"
                      />
                      <input
                        type="text"
                        value={ing.unit}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, unit: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="g"
                        className="h-9 px-2 rounded-lg border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                      />
                      <select
                        value={ing.aisle}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, aisle: e.target.value as IngredientAisle }
                                : item,
                            ),
                          )
                        }
                        className="h-9 px-2 rounded-lg border border-neutral-200 text-[11px] bg-white text-neutral-700 focus:outline-none focus:border-neutral-900"
                      >
                        {INGREDIENT_AISLES.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Rimuovi ingrediente"
                        onClick={() =>
                          setIngredients((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev,
                          )
                        }
                        className="h-9 w-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Steps */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-neutral-700">
                    Procedimento a step
                  </label>
                  <button
                    type="button"
                    onClick={() => setSteps((prev) => [...prev, ''])}
                    className="text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Aggiungi step
                  </button>
                </div>

                <div className="space-y-2">
                  {steps.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="w-6 h-9 flex items-center justify-center text-xs font-mono text-neutral-400 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={2}
                        value={step}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s, i) => (i === idx ? e.target.value : s)),
                          )
                        }
                        placeholder={`Descrivi il passaggio ${idx + 1}...`}
                        className="flex-1 p-2.5 rounded-lg border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        aria-label="Rimuovi passaggio"
                        onClick={() =>
                          setSteps((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev,
                          )
                        }
                        className="h-9 w-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-2 border-t border-neutral-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                >
                  {saving ? 'Salvataggio…' : editingRecipe ? 'Salva modifiche' : 'Salva ricetta'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
