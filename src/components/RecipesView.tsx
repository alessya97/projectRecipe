import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  PenSquare,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { DayOfWeek, MealSlot, Recipe, RecipeCategory } from '../types';
import { QUICK_TAG_SUGGESTIONS, RECIPE_CATEGORIES } from '../utils/mealPrep';
import { CategoryIcon, RecipeImage } from './CategoryIcon';
import { RecipeDetailContent } from './RecipeDetailContent';

interface RecipesViewProps {
  recipes: Recipe[];
  selectedCategory: RecipeCategory | 'Tutte';
  onSelectCategory: (cat: RecipeCategory | 'Tutte') => void;
  mobileDrillActive: boolean;
  onMobileDrillChange: (active: boolean) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedRecipeId: string | null;
  onSelectRecipeId: (id: string | null) => void;
  onOpenMobileModal: (recipe: Recipe) => void;
  onEditRecipe: (recipe: Recipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
  onAssignToPlanner: (
    day: DayOfWeek,
    slot: MealSlot,
    recipeId: string,
    servings: number,
  ) => void;
  onOpenNewRecipe: () => void;
  onOpenAiTab: () => void;
}

export function RecipesView({
  recipes,
  selectedCategory,
  onSelectCategory,
  mobileDrillActive,
  onMobileDrillChange,
  searchQuery,
  onSearchChange,
  selectedRecipeId,
  onSelectRecipeId,
  onOpenMobileModal,
  onEditRecipe,
  onDeleteRecipe,
  onAssignToPlanner,
  onOpenNewRecipe,
  onOpenAiTab,
}: RecipesViewProps) {
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const setMobileDrillActive = onMobileDrillChange;
  const mobileCarouselRef = useRef<HTMLDivElement>(null);
  const desktopCarouselRef = useRef<HTMLDivElement>(null);

  const scrollCarousel = (
    ref: React.RefObject<HTMLDivElement | null>,
    direction: 'left' | 'right',
  ) => {
    if (!ref.current) return;
    const amount = direction === 'left' ? -300 : 300;
    ref.current.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const recentRecipes = useMemo(() => {
    return [...recipes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [recipes]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (selectedCategory !== 'Tutte' && r.category !== selectedCategory) return false;
      if (selectedTag && !r.tags.includes(selectedTag)) return false;
      if (!q) return true;
      const inTitle = r.title.toLowerCase().includes(q);
      const inCategory = r.category.toLowerCase().includes(q);
      const inTags = r.tags.some((t) => t.toLowerCase().includes(q));
      const inIngredients = r.ingredients.some((i) => i.name.toLowerCase().includes(q));
      return inTitle || inCategory || inTags || inIngredients;
    });
  }, [recipes, selectedCategory, selectedTag, searchQuery]);

  const activeDesktopRecipe = useMemo(() => {
    if (filteredRecipes.length === 0) return null;
    const found = filteredRecipes.find((r) => r.id === selectedRecipeId);
    return found ?? filteredRecipes[0];
  }, [filteredRecipes, selectedRecipeId]);

  const showMobileListMode =
    mobileDrillActive || searchQuery.trim().length > 0 || selectedCategory !== 'Tutte' || selectedTag !== null;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* ==================== MOBILE VIEW (< lg) — Faithful to Screen 1 ==================== */}
      <div className="lg:hidden flex-1 flex flex-col bg-white min-h-full">
        {/* Optional Inline Search Bar when toggled from bottom dock */}
        <AnimatePresence>
          {(mobileSearchOpen || searchQuery.trim().length > 0) && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="px-4 pt-2 pb-1"
            >
              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  autoFocus={mobileSearchOpen}
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Cerca per piatto o ingrediente..."
                  className="w-full h-11 pl-10 pr-10 rounded-full bg-[#F3F4F6] text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                />
                <button
                  type="button"
                  aria-label="Chiudi ricerca"
                  onClick={() => {
                    onSearchChange('');
                    setMobileSearchOpen(false);
                  }}
                  className="min-h-[44px] min-w-[44px] absolute right-0 flex items-center justify-center text-neutral-500"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!showMobileListMode ? (
          <div className="flex-1 flex flex-col">
            {/* Recents Horizontal Carousel — centered, breathable margins, horizontally scrollable on mobile & tablet */}
            <section className="pt-4 pb-5 shrink-0 w-full max-w-4xl mx-auto">
              <div className="px-6 sm:px-8 mb-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('Tutte');
                    setMobileDrillActive(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-lg font-bold text-neutral-900 min-h-[44px]"
                >
                  <span>Recenti</span>
                  <ChevronRight className="w-4 h-4 text-neutral-600" aria-hidden="true" />
                </button>

                {recentRecipes.length > 1 && (
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Scorri ricette precedenti"
                      onClick={() => scrollCarousel(mobileCarouselRef, 'left')}
                      className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Scorri ricette successive"
                      onClick={() => scrollCarousel(mobileCarouselRef, 'right')}
                      className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {recentRecipes.length === 0 ? (
                <div className="mx-6 sm:mx-8 rounded-3xl border border-dashed border-neutral-300 p-6 text-center">
                  <p className="text-sm text-neutral-600">Nessuna ricetta salvata.</p>
                  <button
                    type="button"
                    onClick={onOpenNewRecipe}
                    className="mt-3 px-4 py-2 rounded-full bg-neutral-900 text-white text-xs font-semibold"
                  >
                    Crea la prima ricetta
                  </button>
                </div>
              ) : (
                <div
                  ref={mobileCarouselRef}
                  className="flex gap-4 overflow-x-auto no-scrollbar px-6 sm:px-8 py-3 scroll-pl-6 sm:scroll-pl-8 snap-x snap-mandatory"
                >
                  {recentRecipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => onOpenMobileModal(recipe)}
                      className="snap-start shrink-0 w-[238px] sm:w-[264px] text-left bg-white rounded-3xl border border-neutral-200/70 shadow-[0_8px_24px_rgba(15,23,42,0.05)] p-3.5 active:scale-[0.98] transition-transform"
                    >
                      <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-neutral-100 mb-3.5">
                        <RecipeImage
                          src={recipe.imageUrl}
                          alt={recipe.title}
                          className="w-full h-full"
                        />
                      </div>
                      <h3 className="text-base font-bold text-neutral-900 truncate px-0.5">
                        {recipe.title}
                      </h3>
                      <div className="mt-2 space-y-1.5 px-0.5 text-xs text-neutral-500">
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
                          <span className="tabular-nums">{recipe.prepTimeMinutes} minuti</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Tag className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
                          <span>{recipe.category}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Categorie Gray Sheet — straight top edge, continuous to bottom, flat hairline rows */}
            <section className="flex-1 bg-[#F0F1F4] px-6 sm:px-8 pt-6 pb-28">
              <div className="max-w-4xl mx-auto w-full">
                <h2 className="text-lg font-bold text-neutral-900 mb-2">Categorie</h2>
                <div className="divide-y divide-neutral-300/75 border-b border-neutral-300/75">
                  {RECIPE_CATEGORIES.map((category) => {
                    const count = recipes.filter((r) => r.category === category).length;
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => {
                          onSelectCategory(category);
                          setMobileDrillActive(true);
                        }}
                        className="w-full min-h-[54px] px-2 flex items-center justify-between gap-3 text-left hover:bg-black/[0.03] active:bg-black/[0.06] transition-colors"
                      >
                        <span className="flex items-center gap-4 min-w-0">
                          <CategoryIcon
                            category={category}
                            className="w-5 h-5 text-neutral-950 shrink-0"
                          />
                          <span className="text-[15px] font-normal text-neutral-900 truncate">
                            {category}
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono tabular-nums text-neutral-400">
                            {count}
                          </span>
                          <ChevronRight className="w-4 h-4 text-neutral-500" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* Filtered Mobile List View — clean back-arrow-only top bar matching Meal Planner screenshot */
          <div className="flex-1 px-5 sm:px-8 pt-4 pb-28 bg-[#F4F4F2]">
            <div className="max-w-4xl mx-auto w-full space-y-4">
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Torna indietro"
                  onClick={() => {
                    setMobileDrillActive(false);
                    onSelectCategory('Tutte');
                    setSelectedTag(null);
                    onSearchChange('');
                  }}
                  className="w-11 h-11 rounded-full bg-white border border-neutral-200/70 shadow-xs flex items-center justify-center text-neutral-900 active:scale-95 transition-transform"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-end justify-between gap-2 pt-1">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-neutral-500">
                    LA TUA RACCOLTA
                  </p>
                  <h2 className="font-display text-3xl font-bold tracking-tight text-neutral-900 mt-0.5">
                    {selectedCategory === 'Tutte' ? 'Recenti' : selectedCategory}
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-neutral-500 pb-1">
                  {filteredRecipes.length} ricette
                </span>
              </div>

              {/* Category & Quick Tag Horizontal Filters */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => onSelectCategory('Tutte')}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === 'Tutte'
                      ? 'bg-neutral-900 text-white'
                      : 'bg-white border border-neutral-200 text-neutral-700'
                  }`}
                >
                  Tutte
                </button>
                {RECIPE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selectedCategory === cat
                        ? 'bg-neutral-900 text-white'
                        : 'bg-white border border-neutral-200 text-neutral-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {filteredRecipes.length === 0 ? (
                <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center">
                  <p className="text-sm font-medium text-neutral-800">
                    Nessuna ricetta trovata
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Prova a rimuovere i filtri o aggiungi una nuova ricetta.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenNewRecipe}
                    className="mt-4 px-4 py-2.5 rounded-full bg-neutral-900 text-white text-xs font-semibold"
                  >
                    Nuova Ricetta
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredRecipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => onOpenMobileModal(recipe)}
                      className="w-full bg-white rounded-2xl border border-neutral-200/80 p-3 flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform"
                    >
                      <div className="w-20 h-16 rounded-xl overflow-hidden bg-neutral-100 shrink-0">
                        <RecipeImage
                          src={recipe.imageUrl}
                          alt={recipe.title}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-neutral-900 truncate">
                          {recipe.title}
                        </h3>
                        <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500">
                          <span className="tabular-nums">{recipe.prepTimeMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span>{recipe.category}</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Floating Bottom Dock — faithful to Screenshot 1 */}
        <div className="fixed bottom-4 left-4 right-4 z-30 flex items-center justify-between gap-3 pointer-events-none">
          <button
            type="button"
            aria-label="Cerca ricette"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="pointer-events-auto min-h-[48px] min-w-[48px] rounded-full bg-white/95 backdrop-blur-md border border-neutral-200/80 shadow-[0_6px_20px_rgba(15,23,42,0.08)] flex items-center justify-center text-neutral-800 active:scale-95 transition-transform"
          >
            <Search className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenAiTab}
            className="pointer-events-auto flex-1 max-w-[220px] min-h-[48px] px-5 rounded-full bg-white/95 backdrop-blur-md border border-neutral-200/80 shadow-[0_6px_20px_rgba(15,23,42,0.08)] flex items-center justify-center gap-2.5 text-neutral-700 font-medium text-sm active:scale-98 transition-transform"
          >
            <Sparkles className="w-4 h-4 text-neutral-900 shrink-0" aria-hidden="true" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            aria-label="Nuova ricetta"
            onClick={onOpenNewRecipe}
            className="pointer-events-auto min-h-[48px] min-w-[48px] rounded-full bg-white/95 backdrop-blur-md border border-neutral-200/80 shadow-[0_6px_20px_rgba(15,23,42,0.08)] flex items-center justify-center text-neutral-800 active:scale-95 transition-transform"
          >
            <PenSquare className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ==================== DESKTOP VIEW (>= lg) — Centered, Horizontally Scrollable Recents + Split SaaS ==================== */}
      <div className="hidden lg:flex flex-1 flex-col min-h-0 bg-[#F7F8FA] overflow-y-auto">
        <div className="max-w-6xl w-full mx-auto px-8 py-6 flex-1 flex flex-col gap-5">
          {/* Horizontally Scrollable Recenti Carousel Strip (Screen 1 Heritage on Web) */}
          {!searchQuery.trim() && selectedCategory === 'Tutte' && !selectedTag && recentRecipes.length > 0 && (
            <section aria-label="Ricette recenti" className="w-full">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-bold text-neutral-900">Recenti</h2>
                  <span className="text-xs text-neutral-500 tabular-nums">
                    {recipes.length} ricette salvate
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Scorri ricette recenti a sinistra"
                    onClick={() => scrollCarousel(desktopCarouselRef, 'left')}
                    className="w-8 h-8 rounded-full bg-white border border-neutral-200/80 hover:bg-neutral-50 text-neutral-700 flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scorri ricette recenti a destra"
                    onClick={() => scrollCarousel(desktopCarouselRef, 'right')}
                    className="w-8 h-8 rounded-full bg-white border border-neutral-200/80 hover:bg-neutral-50 text-neutral-700 flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div
                ref={desktopCarouselRef}
                className="flex gap-4 overflow-x-auto no-scrollbar py-1.5 px-1 snap-x snap-mandatory"
              >
                {recentRecipes.map((recipe) => {
                  const isSelected = activeDesktopRecipe?.id === recipe.id;
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => onSelectRecipeId(recipe.id)}
                      className={`snap-start shrink-0 w-[216px] text-left bg-white rounded-2xl p-2.5 border transition-all ${
                        isSelected
                          ? 'border-neutral-900 ring-1 ring-neutral-900/10 shadow-xs'
                          : 'border-neutral-200/80 hover:border-neutral-300'
                      }`}
                    >
                      <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-neutral-100 mb-2">
                        <RecipeImage
                          src={recipe.imageUrl}
                          alt={recipe.title}
                          className="w-full h-full"
                        />
                      </div>
                      <p className="text-xs font-bold text-neutral-900 truncate">
                        {recipe.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5 truncate tabular-nums">
                        {recipe.prepTimeMinutes} min · {recipe.category}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

        {/* Segmented Category Filter Bar + Tag Filters — inspired by Screenshot 2 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#ECEEF2] rounded-xl overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => onSelectCategory('Tutte')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'Tutte'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Tutte <span className="font-mono tabular-nums ml-1 text-neutral-400">{recipes.length}</span>
            </button>
            {RECIPE_CATEGORIES.map((cat) => {
              const count = recipes.filter((r) => r.category === cat).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-neutral-900 shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {cat}{' '}
                  <span className="font-mono tabular-nums ml-1 text-neutral-400">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {QUICK_TAG_SUGGESTIONS.slice(0, 4).map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(active ? null : tag)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-neutral-900 border-neutral-900 text-white'
                      : 'bg-white border-neutral-200 text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Master-Detail Split Workspace — directly inspired by Screenshot 2 */}
        <div className="flex-1 min-h-[420px] grid grid-cols-1 lg:grid-cols-[340px_1fr] xl:grid-cols-[380px_1fr] gap-5 items-stretch">
          {/* Left Master List */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 p-3 flex flex-col min-h-0">
            <div className="flex items-center justify-between px-2 pb-2.5 mb-2 border-b border-neutral-100">
              <span className="text-xs font-semibold text-neutral-700">
                Catalogo ({filteredRecipes.length})
              </span>
              {(selectedCategory !== 'Tutte' || selectedTag || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('Tutte');
                    setSelectedTag(null);
                    onSearchChange('');
                  }}
                  className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                >
                  Reimposta filtri
                </button>
              )}
            </div>

            {filteredRecipes.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                <p className="text-sm font-medium text-neutral-800">
                  Nessuna ricetta trovata
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Modifica i criteri di ricerca o crea una nuova ricetta.
                </p>
                <button
                  type="button"
                  onClick={onOpenNewRecipe}
                  className="mt-4 px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold"
                >
                  Nuova Ricetta
                </button>
              </div>
            ) : (
              <div className="overflow-y-auto space-y-2 pr-1">
                {filteredRecipes.map((recipe) => {
                  const isActive = activeDesktopRecipe?.id === recipe.id;
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => onSelectRecipeId(recipe.id)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-3 transition-all ${
                        isActive
                          ? 'bg-[#F8FAFF] border-[#93C5FD] shadow-xs'
                          : 'bg-white border-neutral-200/70 hover:bg-neutral-50'
                      }`}
                    >
                      <div className="w-14 h-12 rounded-lg overflow-hidden bg-neutral-100 shrink-0">
                        <RecipeImage
                          src={recipe.imageUrl}
                          alt={recipe.title}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-neutral-900 truncate">
                          {recipe.title}
                        </p>
                        <p className="text-[11px] text-neutral-500 mt-0.5 truncate tabular-nums">
                          {recipe.prepTimeMinutes} min · {recipe.category} · {recipe.servings} porz.
                          {recipe.calories?.perServing != null &&
                            ` · ${Math.round(recipe.calories.perServing)} kcal`}
                        </p>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#1D4ED8]' : 'text-neutral-300'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Detail Panel */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 p-6 overflow-y-auto">
            {activeDesktopRecipe ? (
              <RecipeDetailContent
                recipe={activeDesktopRecipe}
                onEdit={onEditRecipe}
                onDelete={onDeleteRecipe}
                onAssignToPlanner={onAssignToPlanner}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8">
                <p className="text-sm font-medium text-neutral-700">
                  Seleziona una ricetta dall’elenco per visualizzarne ingredienti e preparazione.
                </p>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
