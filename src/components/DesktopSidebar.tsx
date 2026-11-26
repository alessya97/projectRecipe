import React from 'react';
import {
  CalendarDays,
  ChefHat,
  LogOut,
  Plus,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import type { UserDto } from '../api/client';
import type { ActiveTab, Recipe, RecipeCategory } from '../types';
import { RECIPE_CATEGORIES } from '../utils/mealPrep';
import { CategoryIcon } from './CategoryIcon';

interface DesktopSidebarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  selectedCategory: RecipeCategory | 'Tutte';
  onSelectCategory: (cat: RecipeCategory | 'Tutte') => void;
  recipes: Recipe[];
  plannedCount: number;
  onOpenNewRecipe: () => void;
  user: UserDto;
  onLogout: () => void;
}

export function DesktopSidebar({
  activeTab,
  onChangeTab,
  selectedCategory,
  onSelectCategory,
  recipes,
  plannedCount,
  onOpenNewRecipe,
  user,
  onLogout,
}: DesktopSidebarProps) {
  const targetSlots = 21;
  const progressRatio = Math.min(1, plannedCount / targetSlots);
  const strokeDashoffset = 56.55 * (1 - progressRatio);

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-neutral-200/80 shrink-0 select-none">
      {/* Brand Lockup */}
      <div className="px-5 py-4 flex items-center gap-3 border-b border-neutral-100">
        <div className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
          <ChefHat className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <span className="font-display font-bold text-sm text-neutral-900 block truncate">
            Mensa
          </span>
          <span className="text-[11px] text-neutral-500 block truncate">
            Ricettario & Meal Prep
          </span>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-neutral-400">
            Cucina
          </p>
          <nav className="space-y-1" aria-label="Menu laterale">
            <button
              type="button"
              onClick={() => {
                onSelectCategory('Tutte');
                onChangeTab('recipes');
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'recipes' && selectedCategory === 'Tutte'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <UtensilsCrossed className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Tutte le ricette</span>
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  activeTab === 'recipes' && selectedCategory === 'Tutte'
                    ? 'text-neutral-300'
                    : 'text-neutral-400'
                }`}
              >
                {recipes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('planner')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'planner'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Meal Planner</span>
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  activeTab === 'planner' ? 'text-neutral-300' : 'text-neutral-400'
                }`}
              >
                {plannedCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('grocery')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'grocery'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Lista Spesa & Prep</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('ai')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'ai'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>AI Chef</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Categories Section */}
        <div>
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-neutral-400">
            Categorie
          </p>
          <div className="space-y-0.5">
            {RECIPE_CATEGORIES.map((category) => {
              const count = recipes.filter((r) => r.category === category).length;
              const isSelected = activeTab === 'recipes' && selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => {
                    onSelectCategory(category);
                    onChangeTab('recipes');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CategoryIcon category={category} className="w-4 h-4 shrink-0" />
                    <span>{category}</span>
                  </span>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      isSelected ? 'text-neutral-300' : 'text-neutral-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Weekly Meal Prep Readiness Card — inspired by Screen 2 */}
      <div className="p-3 border-t border-neutral-100 space-y-2.5">
        <div className="rounded-xl bg-[#F7F8FA] border border-neutral-200/80 p-3.5">
          <p className="text-xs font-semibold text-neutral-900">Piano settimanale</p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Pasti assegnati tra pranzi e cene della settimana.
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="#E5E7EB"
                  strokeWidth="2.5"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="#111827"
                  strokeWidth="2.5"
                  strokeDasharray="56.55"
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                />
              </svg>
              <span className="text-[11px] font-medium text-neutral-700 tabular-nums">
                {plannedCount} di {targetSlots}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeTab('planner')}
              className="px-2.5 py-1 rounded-md bg-white border border-neutral-200 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50 transition-colors whitespace-nowrap"
            >
              Apri
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenNewRecipe}
          className="w-full h-9 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-800 flex items-center justify-center gap-1.5 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Aggiungi ricetta</span>
        </button>

        {/* Account */}
        <div className="flex items-center gap-2.5 pt-1">
          <div className="w-8 h-8 rounded-full bg-neutral-900 text-white text-xs font-semibold flex items-center justify-center shrink-0 uppercase">
            {(user.displayName ?? user.email).charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-neutral-900 truncate">{user.displayName ?? 'Il mio account'}</p>
            <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Esci"
            title="Esci"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
