import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '../api/client';
import { CURATED_RECIPE_IMAGES } from '../data/initialRecipes';
import type { Ingredient, IngredientAisle, Recipe, RecipeCategory } from '../types';
import {
  INGREDIENT_AISLES,
  QUICK_TAG_SUGGESTIONS,
  RECIPE_CATEGORIES,
} from '../utils/mealPrep';
import { ImagePrepareError, prepareImageForUpload } from '../utils/image';
import { INGREDIENT_UNITS, QB_UNIT, normalizeIngredientUnit } from '../utils/units';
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
  quantity: null,
  unit: 'g',
  aisle: 'Dispensa',
});

/** Quantità proposta quando si passa da "q.b." a un'unità che richiede un numero. */
const defaultQuantityFor = (unit: string) => (unit === 'g' || unit === 'ml' ? 100 : 1);

/** Unità del form: quelle standard, più quella già salvata se non è in elenco (es. "gambo"). */
const unitOptions = (current: string) =>
  (INGREDIENT_UNITS as readonly string[]).includes(current) ? INGREDIENT_UNITS : [...INGREDIENT_UNITS, current];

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
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
    setImageError(null);
    setUploading(false);
    if (editingRecipe) {
      setTitle(editingRecipe.title);
      setCategory(editingRecipe.category);
      setPrepTimeMinutes(editingRecipe.prepTimeMinutes);
      setServings(editingRecipe.servings);
      setImageUrl(editingRecipe.imageUrl);
      setMealPrepNotes(editingRecipe.mealPrepNotes);
      setTags(editingRecipe.tags);
      setIngredients(
        editingRecipe.ingredients.length > 0
          ? editingRecipe.ingredients.map((i) => ({ ...i, unit: normalizeIngredientUnit(i.unit) }))
          : [emptyIngredient()],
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
      setImageUrl(''); // nessuna copertina finché l'utente non carica la sua foto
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

  const updateIngredient = (idx: number, patch: Partial<Ingredient>) =>
    setIngredients((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));

  const changeUnit = (idx: number, unit: string) => {
    const current = ingredients[idx];
    if (unit === QB_UNIT) return updateIngredient(idx, { unit, quantity: null });
    updateIngredient(idx, {
      unit,
      quantity: current.quantity ?? (current.unit === QB_UNIT ? defaultQuantityFor(unit) : null),
    });
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    setUploading(true);
    try {
      const prepared = await prepareImageForUpload(file);
      const { url } = await api.images.upload(prepared);
      setImageUrl(url);
    } catch (err) {
      setImageError(
        err instanceof ImagePrepareError || err instanceof Error ? err.message : 'Caricamento non riuscito. Riprova.',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = ''; // permette di riselezionare lo stesso file
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Inserisci il nome del piatto.');
      return;
    }

    const validIngredients = ingredients
      .map((i) => {
        const unit = normalizeIngredientUnit(i.unit);
        return { ...i, name: i.name.trim(), unit, quantity: unit === QB_UNIT ? null : i.quantity };
      })
      .filter((i) => i.name.length > 0);

    if (validIngredients.length === 0) {
      setError('Aggiungi almeno un ingrediente valido.');
      return;
    }

    const missingQty = validIngredients.find(
      (i) => i.unit !== QB_UNIT && (i.quantity === null || !Number.isFinite(i.quantity) || i.quantity <= 0),
    );
    if (missingQty) {
      setError(`Indica la quantità di «${missingQty.name}», oppure scegli «q.b.» se non la conosci.`);
      return;
    }
    if (uploading) {
      setError('Attendi il caricamento della foto.');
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
        imageUrl: imageUrl.trim(),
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
          aria-label={editingRecipe ? 'Edit Recipe' : 'New Recipe'}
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
                {editingRecipe ? 'Edit Recipe' : 'New Recipe'}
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

              {/* Cover Image: foto dell'utente oppure un'immagine di esempio */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-2">
                  Foto del piatto
                </label>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleImageFile(e.dataTransfer.files?.[0]);
                  }}
                  className="relative aspect-[16/9] rounded-2xl overflow-hidden border border-dashed border-neutral-300 bg-neutral-50"
                >
                  {imageUrl ? (
                    <RecipeImage src={imageUrl} alt={title || 'Foto del piatto'} className="w-full h-full" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full h-full flex flex-col items-center justify-center gap-2 text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100/70 transition-colors"
                    >
                      <Camera className="w-7 h-7" aria-hidden="true" />
                      <span className="text-xs font-semibold">Carica una foto del tuo piatto</span>
                      <span className="text-[11px] text-neutral-400">JPG, PNG o WebP · trascina qui o tocca per scegliere</span>
                    </button>
                  )}

                  {uploading && (
                    <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex items-center justify-center gap-2 text-xs font-semibold text-neutral-700">
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Caricamento foto…
                    </div>
                  )}

                  {imageUrl && !uploading && (
                    <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 px-3 rounded-full bg-white/95 shadow-sm border border-neutral-200 text-[11px] font-semibold text-neutral-800 inline-flex items-center gap-1.5 hover:bg-white"
                      >
                        <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                        Cambia foto
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        aria-label="Rimuovi foto"
                        className="h-8 w-8 rounded-full bg-white/95 shadow-sm border border-neutral-200 flex items-center justify-center text-neutral-600 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  tabIndex={-1}
                  aria-label="Scegli una foto del piatto"
                  onChange={(e) => void handleImageFile(e.target.files?.[0])}
                />
                {imageError && <p className="mt-1.5 text-[11px] font-medium text-rose-600">{imageError}</p>}

                <p className="mt-3 mb-1.5 text-[11px] text-neutral-500">Oppure scegli un’immagine di esempio</p>
                <div className="grid grid-cols-6 gap-2">
                  {CURATED_RECIPE_IMAGES.map((img) => {
                    const selected = imageUrl === img.url;
                    return (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => setImageUrl(img.url)}
                        title={img.label}
                        aria-label={`Usa immagine di esempio: ${img.label}`}
                        aria-pressed={selected}
                        className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all ${
                          selected
                            ? 'border-neutral-900 ring-2 ring-neutral-900/20'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <RecipeImage src={img.url} alt={img.label} className="w-full h-full" />
                      </button>
                    );
                  })}
                </div>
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

                <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_72px_108px_120px_32px] gap-2 px-0.5 mb-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                  <span>Nome</span>
                  <span>Quantità</span>
                  <span>Unità</span>
                  <span>Reparto</span>
                  <span />
                </div>

                <div className="space-y-3 sm:space-y-2">
                  {ingredients.map((ing, idx) => {
                    const isQb = ing.unit === QB_UNIT;
                    return (
                      <div
                        key={ing.id}
                        className="grid grid-cols-[72px_108px_minmax(0,1fr)_32px] sm:grid-cols-[minmax(0,1fr)_72px_108px_120px_32px] gap-2 items-center"
                      >
                        <input
                          type="text"
                          value={ing.name}
                          onChange={(e) => updateIngredient(idx, { name: e.target.value })}
                          placeholder="Ingrediente"
                          aria-label={`Nome ingrediente ${idx + 1}`}
                          className="col-span-4 sm:col-span-1 h-9 px-2.5 rounded-lg border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                        />
                        <input
                          type="number"
                          step="any"
                          min={0}
                          inputMode="decimal"
                          disabled={isQb}
                          value={isQb ? '' : (ing.quantity ?? '')}
                          placeholder={isQb ? '—' : ing.unit === 'g' || ing.unit === 'ml' ? '100' : '1'}
                          onChange={(e) =>
                            updateIngredient(idx, { quantity: e.target.value === '' ? null : Number(e.target.value) })
                          }
                          aria-label={`Quantità ingrediente ${idx + 1}`}
                          title={isQb ? 'Quanto basta: nessuna quantità da indicare' : undefined}
                          className="h-9 px-2 rounded-lg border border-neutral-200 text-xs font-mono tabular-nums text-neutral-900 placeholder:text-neutral-300 disabled:bg-neutral-50 disabled:text-neutral-400 focus:outline-none focus:border-neutral-900"
                        />
                        <select
                          value={ing.unit}
                          onChange={(e) => changeUnit(idx, e.target.value)}
                          aria-label={`Unità ingrediente ${idx + 1}`}
                          className="h-9 px-2 rounded-lg border border-neutral-200 text-xs bg-white text-neutral-900 focus:outline-none focus:border-neutral-900"
                        >
                          {unitOptions(ing.unit).map((u) => (
                            <option key={u} value={u}>
                              {u === QB_UNIT ? 'q.b. (quanto basta)' : u}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ing.aisle}
                          onChange={(e) => updateIngredient(idx, { aisle: e.target.value as IngredientAisle })}
                          aria-label={`Reparto ingrediente ${idx + 1}`}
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
                            setIngredients((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
                          }
                          className="h-9 w-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-neutral-500">
                  Non sai la dose? Scegli <span className="font-semibold">q.b.</span> (quanto basta, es. sale, pepe, olio per
                  condire) oppure <span className="font-semibold">pizzico</span> per le piccole quantità.
                </p>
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
