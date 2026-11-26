import React from 'react';
import { CalendarDays, LogOut, Plus, Search, ShoppingBag, Sparkles, Utensils } from 'lucide-react';
import { motion } from 'motion/react';
import type { ActiveTab } from '../types';

interface TopNavProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenNewRecipe: () => void;
  hideMobileTopBar?: boolean;
  onLogout: () => void;
}

const DESKTOP_TABS: { id: ActiveTab; label: string }[] = [
  { id: 'recipes', label: 'Ricettario' },
  { id: 'planner', label: 'Meal Planner' },
  { id: 'grocery', label: 'Lista Spesa' },
  { id: 'ai', label: 'AI Chef' },
];

const MOBILE_TABS: { id: ActiveTab; label: string; icon: 'recipes' | 'ai' | 'planner' }[] = [
  { id: 'recipes', label: 'Ricette', icon: 'recipes' },
  { id: 'ai', label: 'AI Chef', icon: 'ai' },
  { id: 'planner', label: 'Planner', icon: 'planner' },
];

const PAGE_TITLES: Record<ActiveTab, { title: string; subtitle: string }> = {
  recipes: {
    title: 'Ricettario',
    subtitle: 'Organizza le tue ricette personali, porzioni e note di conservazione',
  },
  planner: {
    title: 'Meal Planner',
    subtitle: 'Pianifica pranzi e cene della settimana ottimizzando le preparazioni',
  },
  grocery: {
    title: 'Lista della Spesa',
    subtitle: 'Ingredienti aggregati automaticamente dal tuo piano settimanale',
  },
  ai: {
    title: 'AI Meal Prep Chef',
    subtitle: 'Assistente connesso al tuo catalogo personale per creare piani su misura',
  },
};

export function TopNav({
  activeTab,
  onChangeTab,
  searchQuery,
  onSearchChange,
  onOpenNewRecipe,
  hideMobileTopBar = false,
  onLogout,
}: TopNavProps) {
  const effectiveMobileTab: ActiveTab = activeTab === 'grocery' ? 'planner' : activeTab;
  const pageInfo = PAGE_TITLES[activeTab];

  return (
    <>
      {/* Mobile Top Pill Navigation — hidden when drilled into Recenti or Category */}
      {!hideMobileTopBar && (
        <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md px-4 pt-3 pb-2.5 border-b border-neutral-100">
          <div className="flex items-center justify-between gap-2">
            <nav
              aria-label="Navigazione principale"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar"
            >
              {MOBILE_TABS.map((tab) => {
                const isActive = effectiveMobileTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeTab(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative min-h-[44px] flex items-center justify-center gap-2 rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 ${
                      isActive
                        ? 'px-5 text-neutral-900 font-semibold'
                        : 'w-12 px-0 text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="mobileNavPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#F1F2F6]"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="absolute inset-0 rounded-full bg-[#F5F6F9] hover:bg-[#ECEEF3] transition-colors"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2 text-sm">
                      {tab.icon === 'recipes' && (
                        <Utensils className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      {tab.icon === 'ai' && (
                        <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      {tab.icon === 'planner' && (
                        <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      {isActive && <span>{tab.label}</span>}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeTab('grocery')}
              aria-label="Lista della Spesa"
              className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 ${
                activeTab === 'grocery'
                  ? 'bg-neutral-900 text-white'
                  : 'bg-[#F5F6F9] text-neutral-700 hover:bg-[#ECEEF3]'
              }`}
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Esci"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center bg-[#F5F6F9] text-neutral-700 hover:bg-[#ECEEF3] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
            </div>
          </div>
        </header>
      )}

      {/* Desktop Top Workspace Bar — combines Screen 1 fluid pill switcher + Screen 2 SaaS header */}
      <header className="hidden lg:flex items-center justify-between gap-6 px-7 py-4 bg-white border-b border-neutral-200/80 shrink-0">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-neutral-900 truncate">
            {pageInfo.title}
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5 truncate">{pageInfo.subtitle}</p>
        </div>

        {/* Fluid animated pill navbar */}
        <nav
          aria-label="Sezioni principali"
          className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-full shrink-0"
        >
          {DESKTOP_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-4 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 ${
                  isActive ? 'text-neutral-900' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktopNavPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 bg-white rounded-full shadow-xs border border-neutral-200/60"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <div className="relative w-56 xl:w-64">
            <Search
              className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeTab !== 'recipes' && e.target.value.trim()) {
                  onChangeTab('recipes');
                }
              }}
              placeholder="Cerca ricette o ingredienti..."
              aria-label="Cerca ricette o ingredienti"
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#F7F8FA] border border-neutral-200 rounded-full text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:bg-white focus:border-neutral-400 transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={() => onChangeTab('ai')}
            className="h-9 px-4 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#1D4ED8] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewRecipe}
            className="h-9 px-4 rounded-full bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Nuova Ricetta</span>
          </button>
        </div>
      </header>
    </>
  );
}
