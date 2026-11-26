import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AiChefView } from './components/AiChefView';
import { DesktopSidebar } from './components/DesktopSidebar';
import { MealPlannerView } from './components/MealPlannerView';
import { RecipeDetailModal } from './components/RecipeDetailModal';
import { RecipeFormModal } from './components/RecipeFormModal';
import { RecipesView } from './components/RecipesView';
import { TopNav } from './components/TopNav';
import {
  CURATED_RECIPE_IMAGES,
  INITIAL_RECIPES,
  INITIAL_WEEKLY_PLAN,
} from './data/initialRecipes';
import type {
  ActiveTab,
  ChatMessage,
  DayOfWeek,
  MealSlot,
  PlannedMeal,
  ProposedMealAction,
  Recipe,
  RecipeCategory,
  SuggestedRecipeDraft,
} from './types';

const STORAGE_KEYS = {
  recipes: 'mensa_recipes_v1',
  plan: 'mensa_plan_v1',
  groceryChecked: 'mensa_checked_v1',
  chat: 'mensa_chat_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [recipes, setRecipes] = useState<Recipe[]>(() =>
    readStorage<Recipe[]>(STORAGE_KEYS.recipes, INITIAL_RECIPES),
  );
  const [plan, setPlan] = useState<PlannedMeal[]>(() =>
    readStorage<PlannedMeal[]>(STORAGE_KEYS.plan, INITIAL_WEEKLY_PLAN),
  );
  const [checkedGroceryKeys, setCheckedGroceryKeys] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.groceryChecked, []),
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>(STORAGE_KEYS.chat, []),
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('recipes');
  const [selectedCategory, setSelectedCategory] = useState<RecipeCategory | 'Tutte'>('Tutte');
  const [mobileDrillActive, setMobileDrillActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(
    () => INITIAL_RECIPES[0]?.id ?? null,
  );
  const [mobileModalRecipe, setMobileModalRecipe] = useState<Recipe | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.recipes, JSON.stringify(recipes));
    } catch {
      // Ignore storage quota errors
    }
  }, [recipes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(plan));
    } catch {
      // Ignore storage quota errors
    }
  }, [plan]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.groceryChecked,
        JSON.stringify(checkedGroceryKeys),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedGroceryKeys]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.chat, JSON.stringify(chatMessages));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatMessages]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const handleSaveRecipe = (
    data: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    const now = new Date().toISOString();
    if (existingId) {
      setRecipes((prev) =>
        prev.map((r) =>
          r.id === existingId ? { ...r, ...data, updatedAt: now } : r,
        ),
      );
      setSelectedRecipeId(existingId);
      showToast(`"${data.title}" aggiornata`);
    } else {
      const newRecipe: Recipe = {
        ...data,
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      setRecipes((prev) => [newRecipe, ...prev]);
      setSelectedRecipeId(newRecipe.id);
      showToast(`"${newRecipe.title}" salvata nel ricettario`);
    }
  };

  const handleDeleteRecipe = (recipeId: string) => {
    const target = recipes.find((r) => r.id === recipeId);
    setRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setPlan((prev) => prev.filter((p) => p.recipeId !== recipeId));
    if (selectedRecipeId === recipeId) {
      setSelectedRecipeId(null);
    }
    if (target) {
      showToast(`"${target.title}" rimossa`);
    }
  };

  const handleAssignToPlanner = (
    day: DayOfWeek,
    slot: MealSlot,
    recipeId: string,
    servings: number,
    note?: string,
  ) => {
    setPlan((prev) => {
      const filtered = prev.filter((m) => !(m.day === day && m.slot === slot));
      return [
        ...filtered,
        {
          id: `plan-${day}-${slot}-${Date.now()}`,
          day,
          slot,
          recipeId,
          servings,
          note,
        },
      ];
    });
    const rec = recipes.find((r) => r.id === recipeId);
    showToast(
      rec
        ? `${rec.title} assegnato a ${day} (${slot})`
        : `Pasto aggiornato per ${day}`,
    );
  };

  const handleUpdateMealServings = (mealId: string, servings: number) => {
    setPlan((prev) =>
      prev.map((m) => (m.id === mealId ? { ...m, servings } : m)),
    );
  };

  const handleRemoveMeal = (mealId: string) => {
    setPlan((prev) => prev.filter((m) => m.id !== mealId));
  };

  const handleToggleGroceryKey = (key: string) => {
    setCheckedGroceryKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleApplyProposedPlan = (
    messageId: string,
    meals: ProposedMealAction[],
  ) => {
    setPlan((prev) => {
      const next = [...prev];
      for (const item of meals) {
        const idx = next.findIndex(
          (m) => m.day === item.day && m.slot === item.slot,
        );
        const entry: PlannedMeal = {
          id: `plan-${item.day}-${item.slot}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          day: item.day,
          slot: item.slot,
          recipeId: item.recipeId,
          servings: item.servings || 2,
          note: item.note,
        };
        if (idx >= 0) {
          next[idx] = entry;
        } else {
          next.push(entry);
        }
      }
      return next;
    });

    setChatMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, applied: true } : m)),
    );
    showToast(`Applicati ${meals.length} pasti al calendario settimanale`);
  };

  const handleSaveSuggestedRecipe = (
    messageId: string,
    draft: SuggestedRecipeDraft,
  ) => {
    const now = new Date().toISOString();
    const newRecipe: Recipe = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: draft.title,
      category: (['Primi', 'Secondi', 'Dolci', 'Lievitati', 'Colazione', 'Contorni'].includes(
        draft.category,
      )
        ? draft.category
        : 'Primi') as RecipeCategory,
      prepTimeMinutes: draft.prepTimeMinutes || 25,
      servings: draft.servings || 2,
      imageUrl: CURATED_RECIPE_IMAGES[0].url,
      tags: draft.tags || ['Meal Prep'],
      mealPrepNotes: draft.mealPrepNotes || '',
      ingredients: (draft.ingredients || []).map((ing, i) => ({
        ...ing,
        id: `ing-${Date.now()}-${i}`,
      })),
      steps: draft.steps || [],
      createdAt: now,
      updatedAt: now,
    };

    setRecipes((prev) => [newRecipe, ...prev]);
    setChatMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, savedSuggestion: true } : m)),
    );
    showToast(`"${newRecipe.title}" aggiunta al ricettario`);
  };

  const handleOpenRecipeById = (recipeId: string) => {
    const found = recipes.find((r) => r.id === recipeId);
    if (found) {
      setMobileModalRecipe(found);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen flex bg-white text-neutral-900 overflow-x-hidden lg:overflow-hidden">
      {/* Desktop Sidebar */}
      <DesktopSidebar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        recipes={recipes}
        plannedCount={plan.length}
        onOpenNewRecipe={() => {
          setEditingRecipe(null);
          setFormOpen(true);
        }}
      />

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen lg:min-h-0">
        <TopNav
          activeTab={activeTab}
          onChangeTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'recipes') {
              setMobileDrillActive(false);
            }
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenNewRecipe={() => {
            setEditingRecipe(null);
            setFormOpen(true);
          }}
          hideMobileTopBar={activeTab === 'recipes' && mobileDrillActive}
        />

        <main className="flex-1 flex flex-col min-h-0 relative">
          <AnimatePresence mode="wait">
            {activeTab === 'recipes' && (
              <motion.div
                key="view-recipes"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 flex flex-col min-h-0"
              >
                <RecipesView
                  recipes={recipes}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  mobileDrillActive={mobileDrillActive}
                  onMobileDrillChange={setMobileDrillActive}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedRecipeId={selectedRecipeId}
                  onSelectRecipeId={setSelectedRecipeId}
                  onOpenMobileModal={(r) => setMobileModalRecipe(r)}
                  onEditRecipe={(r) => {
                    setEditingRecipe(r);
                    setFormOpen(true);
                  }}
                  onDeleteRecipe={handleDeleteRecipe}
                  onAssignToPlanner={handleAssignToPlanner}
                  onOpenNewRecipe={() => {
                    setEditingRecipe(null);
                    setFormOpen(true);
                  }}
                  onOpenAiTab={() => setActiveTab('ai')}
                />
              </motion.div>
            )}

            {(activeTab === 'planner' || activeTab === 'grocery') && (
              <motion.div
                key="view-planner"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 flex flex-col min-h-0"
              >
                <MealPlannerView
                  mode={activeTab === 'grocery' ? 'grocery' : 'planner'}
                  onSwitchMode={(m) => setActiveTab(m)}
                  recipes={recipes}
                  plan={plan}
                  checkedGroceryKeys={checkedGroceryKeys}
                  onToggleGroceryKey={handleToggleGroceryKey}
                  onAssignMeal={handleAssignToPlanner}
                  onUpdateMealServings={handleUpdateMealServings}
                  onRemoveMeal={handleRemoveMeal}
                  onClearPlan={() => {
                    setPlan([]);
                    setCheckedGroceryKeys([]);
                    showToast('Piano settimanale svuotato');
                  }}
                  onOpenRecipe={(r) => setMobileModalRecipe(r)}
                  onOpenAiTab={() => setActiveTab('ai')}
                  onOpenNewRecipe={() => {
                    setEditingRecipe(null);
                    setFormOpen(true);
                  }}
                />
              </motion.div>
            )}

            {activeTab === 'ai' && (
              <motion.div
                key="view-ai"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 flex flex-col min-h-0"
              >
                <AiChefView
                  recipes={recipes}
                  currentPlan={plan}
                  messages={chatMessages}
                  onAppendMessage={(msg) =>
                    setChatMessages((prev) => [...prev, msg])
                  }
                  onClearMessages={() => {
                    setChatMessages([]);
                    showToast('Nuova chat avviata');
                  }}
                  onApplyProposedPlan={handleApplyProposedPlan}
                  onSaveSuggestedRecipe={handleSaveSuggestedRecipe}
                  onOpenRecipeById={handleOpenRecipeById}
                  onGoToPlanner={() => setActiveTab('planner')}
                  onGoToRecipesSearch={() => setActiveTab('recipes')}
                  onOpenNewRecipe={() => {
                    setEditingRecipe(null);
                    setFormOpen(true);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      {/* Modals */}
      <RecipeDetailModal
        recipe={mobileModalRecipe}
        onClose={() => setMobileModalRecipe(null)}
        onEdit={(r) => {
          setEditingRecipe(r);
          setFormOpen(true);
        }}
        onDelete={handleDeleteRecipe}
        onAssignToPlanner={handleAssignToPlanner}
      />

      <RecipeFormModal
        isOpen={formOpen}
        editingRecipe={editingRecipe}
        onClose={() => {
          setFormOpen(false);
          setEditingRecipe(null);
        }}
        onSave={handleSaveRecipe}
      />

      {/* Toast Feedback */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 bg-neutral-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-medium"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
