import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toGrocery, toPlan, toRecipe, toRecipeInput } from './api/adapters';
import {
  api,
  ApiError,
  setUnauthorizedHandler,
  type ChatMessageDto,
  type ShoppingListDto,
  type WeekDto,
} from './api/client';
import { AiChefView } from './components/AiChefView';
import { DesktopSidebar } from './components/DesktopSidebar';
import { MealPlannerView } from './components/MealPlannerView';
import { RecipeDetailModal } from './components/RecipeDetailModal';
import { RecipeFormModal } from './components/RecipeFormModal';
import { RecipesView } from './components/RecipesView';
import { TopNav } from './components/TopNav';
import type { ActiveTab, DayOfWeek, MealSlot, Recipe, RecipeCategory } from './types';

/** Nessun login: all'avvio si riprende (o si crea) il ricettario ospite di questo browser. */
type SessionState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };
type Toast = { message: string; tone: 'success' | 'error' };

const WEEK = 'current';

const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : 'Qualcosa è andato storto. Riprova.';

export default function App() {
  const [session, setSession] = useState<SessionState>({ status: 'loading' });

  // --- Dati dal server -----------------------------------------------------
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [week, setWeek] = useState<WeekDto | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingListDto | null>(null);
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageDto[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // --- Stato UI --------------------------------------------------------------
  const [activeTab, setActiveTab] = useState<ActiveTab>('recipes');
  const [selectedCategory, setSelectedCategory] = useState<RecipeCategory | 'Tutte'>('Tutte');
  const [mobileDrillActive, setMobileDrillActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [mobileModalRecipeId, setMobileModalRecipeId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const plan = useMemo(() => toPlan(week), [week]);
  const grocery = useMemo(() => toGrocery(shoppingList), [shoppingList]);
  // Il modal legge sempre la versione aggiornata della ricetta (es. dopo una stima kcal).
  const mobileModalRecipe = recipes.find((r) => r.id === mobileModalRecipeId) ?? null;

  const showToast = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast((curr) => (curr?.message === message ? null : curr)), 3200);
  }, []);
  const showError = useCallback((err: unknown) => showToast(errorMessage(err), 'error'), [showToast]);

  // --- Sessione --------------------------------------------------------------
  const resetData = useCallback(() => {
    setRecipes([]);
    setWeek(null);
    setShoppingList(null);
    setChatSessionId(null);
    setChatMessages([]);
    setSelectedRecipeId(null);
  }, []);

  // Più 401 in parallelo (es. le richieste di loadAll) devono avviare UNA sola
  // sessione, altrimenti il server creerebbe più ricettari ospite.
  const sessionStarting = useRef(false);
  const startSession = useCallback(() => {
    if (sessionStarting.current) return;
    sessionStarting.current = true;
    setSession({ status: 'loading' });
    api.session
      .start()
      .then(() => setSession({ status: 'ready' }))
      .catch((err) => setSession({ status: 'error', message: errorMessage(err) }))
      .finally(() => {
        sessionStarting.current = false;
      });
  }, []);

  useEffect(() => {
    // Un 401 significa cookie scaduto o cancellato: si riparte con una nuova sessione.
    setUnauthorizedHandler(() => {
      resetData();
      startSession();
    });
    startSession();
  }, [resetData, startSession]);

  const loadAll = useCallback(async () => {
    setDataLoading(true);
    setLoadError(null);
    try {
      const [recipeList, currentWeek, { sessions }] = await Promise.all([
        api.recipes.list({ limit: 100 }),
        api.planner.getWeek(WEEK),
        api.chat.listSessions(),
      ]);
      const mapped = recipeList.items.map(toRecipe);
      setRecipes(mapped);
      setSelectedRecipeId((curr) => curr ?? mapped[0]?.id ?? null);
      setWeek(currentWeek);
      if (sessions[0]) {
        const { messages } = await api.chat.getSession(sessions[0].id);
        setChatSessionId(sessions[0].id);
        setChatMessages(messages);
      }
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session.status === 'ready') void loadAll();
  }, [session.status, loadAll]);

  // La lista della spesa dipende da piano e ricette: si ricarica quando cambiano
  // e la sezione è aperta.
  useEffect(() => {
    if (session.status !== 'ready' || activeTab !== 'grocery') return;
    let cancelled = false;
    api.planner
      .shoppingList(WEEK)
      .then((list) => !cancelled && setShoppingList(list))
      .catch((err) => !cancelled && showError(err));
    return () => {
      cancelled = true;
    };
  }, [session.status, activeTab, week, recipes, showError]);

  // --- Ricette ---------------------------------------------------------------
  const refreshWeek = async () => setWeek(await api.planner.getWeek(WEEK));

  const upsertLocalRecipe = (recipe: Recipe) =>
    setRecipes((prev) =>
      prev.some((r) => r.id === recipe.id) ? prev.map((r) => (r.id === recipe.id ? recipe : r)) : [recipe, ...prev],
    );

  /** Lancia ApiError: il form la mostra all'utente e resta aperto. */
  const handleSaveRecipe = async (data: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    const input = toRecipeInput(data);
    const saved = toRecipe(existingId ? await api.recipes.update(existingId, input) : await api.recipes.create(input));
    upsertLocalRecipe(saved);
    setSelectedRecipeId(saved.id);
    showToast(existingId ? `"${saved.title}" aggiornata` : `"${saved.title}" salvata nel ricettario`);
    // Porzioni e kcal della ricetta si riflettono sul planner.
    if (existingId) void refreshWeek().catch(showError);
  };

  const handleDeleteRecipe = async (recipeId: string) => {
    const target = recipes.find((r) => r.id === recipeId);
    try {
      await api.recipes.remove(recipeId);
      setRecipes((prev) => prev.filter((r) => r.id !== recipeId));
      if (selectedRecipeId === recipeId) setSelectedRecipeId(null);
      if (mobileModalRecipeId === recipeId) setMobileModalRecipeId(null);
      await refreshWeek(); // il server rimuove anche i pasti che la usavano
      if (target) showToast(`"${target.title}" rimossa`);
    } catch (err) {
      showError(err);
    }
  };

  // --- Planner ---------------------------------------------------------------
  const handleAssignToPlanner = async (
    day: DayOfWeek,
    slot: MealSlot,
    recipeId: string,
    servings: number,
    note?: string,
  ) => {
    try {
      setWeek(await api.planner.upsertSlot(WEEK, { day, mealType: slot, recipeId, servings, notes: note ?? null }));
      const rec = recipes.find((r) => r.id === recipeId);
      showToast(rec ? `${rec.title} assegnato a ${day} (${slot})` : `Pasto aggiornato per ${day}`);
    } catch (err) {
      showError(err);
    }
  };

  const handleUpdateMealServings = async (mealId: string, servings: number) => {
    try {
      setWeek(await api.planner.updateSlot(mealId, { servings }));
    } catch (err) {
      showError(err);
    }
  };

  const handleRemoveMeal = async (mealId: string) => {
    try {
      setWeek(await api.planner.removeSlot(mealId));
    } catch (err) {
      showError(err);
    }
  };

  const handleClearPlan = async () => {
    try {
      setWeek(await api.planner.clearWeek(WEEK));
      setShoppingList(null);
      showToast('Piano settimanale svuotato');
    } catch (err) {
      showError(err);
    }
  };

  /** Spunta ottimistica: aggiorna subito la UI, ripristina se il server fallisce. */
  const handleToggleGroceryItem = async (key: string, checked: boolean) => {
    const apply = (value: boolean) =>
      setShoppingList((prev) =>
        prev
          ? {
              ...prev,
              aisles: prev.aisles.map((a) => ({
                ...a,
                items: a.items.map((i) => (i.key === key ? { ...i, checked: value } : i)),
              })),
              totals: { ...prev.totals, checked: prev.totals.checked + (value ? 1 : -1) },
            }
          : prev,
      );
    apply(checked);
    try {
      await api.planner.setShoppingCheck(WEEK, key, checked);
    } catch (err) {
      apply(!checked);
      showError(err);
    }
  };

  // --- Chat ------------------------------------------------------------------
  /** Lancia l'errore: la vista chat lo mostra sotto la conversazione. */
  const handleSendChat = async (content: string) => {
    let sessionId = chatSessionId;
    if (!sessionId) {
      sessionId = (await api.chat.createSession()).id;
      setChatSessionId(sessionId);
    }
    const optimistic: ChatMessageDto = {
      id: `pending-${Date.now()}`,
      sessionId,
      role: 'user',
      content,
      actions: [],
      meta: { batchPrepTips: [], warnings: [], usesExternalIdeas: false, fallbackReason: null },
      degraded: false,
      createdAt: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, optimistic]);
    try {
      const { userMessage, assistantMessage } = await api.chat.send(sessionId, content, WEEK);
      setChatMessages((prev) => [...prev.filter((m) => m.id !== optimistic.id), userMessage, assistantMessage]);
    } catch (err) {
      setChatMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      throw err;
    }
  };

  const handleNewChat = () => {
    setChatSessionId(null);
    setChatMessages([]);
    showToast('Nuova chat avviata');
  };

  const replaceMessage = (message: ChatMessageDto) =>
    setChatMessages((prev) => prev.map((m) => (m.id === message.id ? message : m)));

  const handleApplyAction = async (messageId: string, actionId: string) => {
    try {
      const result = await api.chat.applyAction(messageId, actionId);
      replaceMessage(result.message);
      if (result.week) setWeek(result.week);
      if (result.recipe) {
        const recipe = toRecipe(result.recipe);
        upsertLocalRecipe(recipe);
        await refreshWeek(); // kcal della ricetta modificata → planner
        showToast(`"${recipe.title}" salvata nel ricettario`);
      } else {
        showToast('Proposta applicata al planner');
      }
    } catch (err) {
      showError(err);
      // In caso di conflitto (già applicata altrove) ricarica lo stato reale.
      if (err instanceof ApiError && err.status === 409 && chatSessionId) {
        const { messages } = await api.chat.getSession(chatSessionId);
        setChatMessages(messages);
      }
    }
  };

  const handleDismissAction = async (messageId: string, actionId: string) => {
    try {
      replaceMessage((await api.chat.dismissAction(messageId, actionId)).message);
    } catch (err) {
      showError(err);
    }
  };

  // --- Render ----------------------------------------------------------------
  if (session.status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F4F2]">
        <Loader2 className="w-6 h-6 animate-spin text-neutral-500" aria-label="Loading" />
      </div>
    );
  }

  if (session.status === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#F4F4F2]">
        <AlertCircle className="w-6 h-6 text-rose-500" aria-hidden="true" />
        <p className="text-sm text-neutral-700">{session.message}</p>
        <button
          type="button"
          onClick={startSession}
          className="h-9 px-4 rounded-full bg-neutral-900 text-white text-xs font-semibold"
        >
          Riprova
        </button>
      </div>
    );
  }

  const openNewRecipe = () => {
    setEditingRecipe(null);
    setFormOpen(true);
  };

  return (
    <div className="min-h-screen lg:h-screen flex bg-white text-neutral-900 overflow-x-hidden lg:overflow-hidden">
      <DesktopSidebar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        recipes={recipes}
        plannedCount={plan.length}
        onOpenNewRecipe={openNewRecipe}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen lg:min-h-0">
        <TopNav
          activeTab={activeTab}
          onChangeTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'recipes') setMobileDrillActive(false);
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenNewRecipe={openNewRecipe}
          hideMobileTopBar={activeTab === 'recipes' && mobileDrillActive}
        />

        <main className="flex-1 flex flex-col min-h-0 relative">
          {dataLoading && recipes.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-neutral-400" aria-label="Caricamento dati" />
            </div>
          ) : loadError ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <AlertCircle className="w-6 h-6 text-rose-500" aria-hidden="true" />
              <p className="text-sm text-neutral-700">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="h-9 px-4 rounded-full bg-neutral-900 text-white text-xs font-semibold"
              >
                Riprova
              </button>
            </div>
          ) : (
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
                    onOpenMobileModal={(r) => setMobileModalRecipeId(r.id)}
                    onEditRecipe={(r) => {
                      setEditingRecipe(r);
                      setFormOpen(true);
                    }}
                    onDeleteRecipe={handleDeleteRecipe}
                    onAssignToPlanner={handleAssignToPlanner}
                    onOpenNewRecipe={openNewRecipe}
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
                    calories={week?.calories ?? null}
                    grocery={grocery}
                    groceryLoading={activeTab === 'grocery' && shoppingList === null}
                    onToggleGroceryItem={handleToggleGroceryItem}
                    onAssignMeal={handleAssignToPlanner}
                    onUpdateMealServings={handleUpdateMealServings}
                    onRemoveMeal={handleRemoveMeal}
                    onClearPlan={handleClearPlan}
                    onOpenRecipe={(r) => setMobileModalRecipeId(r.id)}
                    onOpenAiTab={() => setActiveTab('ai')}
                    onOpenNewRecipe={openNewRecipe}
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
                    recipeCount={recipes.length}
                    plannedCount={plan.length}
                    messages={chatMessages}
                    onSend={handleSendChat}
                    onNewChat={handleNewChat}
                    onApplyAction={handleApplyAction}
                    onDismissAction={handleDismissAction}
                    onOpenRecipeById={(id) => setMobileModalRecipeId(id)}
                    onGoToPlanner={() => setActiveTab('planner')}
                    onGoToRecipesSearch={() => setActiveTab('recipes')}
                    onOpenNewRecipe={openNewRecipe}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>
      </div>

      <RecipeDetailModal
        recipe={mobileModalRecipe}
        onClose={() => setMobileModalRecipeId(null)}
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

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-[60] max-w-sm px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-medium ${
              toast.tone === 'error' ? 'bg-rose-600 text-white' : 'bg-neutral-900 text-white'
            }`}
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
