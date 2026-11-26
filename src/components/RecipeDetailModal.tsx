import React from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { DayOfWeek, MealSlot, Recipe } from '../types';
import { RecipeDetailContent } from './RecipeDetailContent';

interface RecipeDetailModalProps {
  recipe: Recipe | null;
  onClose: () => void;
  onEdit: (recipe: Recipe) => void;
  onDelete: (recipeId: string) => void;
  onAssignToPlanner: (
    day: DayOfWeek,
    slot: MealSlot,
    recipeId: string,
    servings: number,
  ) => void;
}

export function RecipeDetailModal({
  recipe,
  onClose,
  onEdit,
  onDelete,
  onAssignToPlanner,
}: RecipeDetailModalProps) {
  return (
    <AnimatePresence>
      {recipe && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={recipe.title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-950/40 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-2xl max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-neutral-200 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-100 shrink-0">
              <span className="text-xs font-semibold text-neutral-500">
                Dettaglio ricetta
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi dettaglio"
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 sm:p-6">
              <RecipeDetailContent
                recipe={recipe}
                compactHeader
                onEdit={(r) => {
                  onClose();
                  onEdit(r);
                }}
                onDelete={(id) => {
                  onDelete(id);
                  onClose();
                }}
                onAssignToPlanner={onAssignToPlanner}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
