import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  PenSquare,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { ApiError, type ChatMessageDto } from '../api/client';
import { ChatActionCard } from './ChatActionCard';

interface AiChefViewProps {
  recipeCount: number;
  plannedCount: number;
  messages: ChatMessageDto[];
  /** Invia il messaggio al server; rifiuta con un errore da mostrare. */
  onSend: (content: string) => Promise<void>;
  onNewChat: () => void;
  onApplyAction: (messageId: string, actionId: string) => Promise<void>;
  onDismissAction: (messageId: string, actionId: string) => Promise<void>;
  onOpenRecipeById: (recipeId: string) => void;
  onGoToPlanner: () => void;
  onGoToRecipesSearch: () => void;
  onOpenNewRecipe: () => void;
}

const QUICK_CHIPS = [
  {
    label: 'Pranzo e cena leggeri',
    prompt: 'Organizzami pranzo e cena leggeri da lunedì a venerdì',
  },
  {
    label: 'Cosa mangio oggi?',
    prompt: 'Cosa mangio oggi?',
  },
  {
    label: 'Ricette veloci',
    prompt: 'Ricette veloci sotto 30 minuti',
  },
  {
    label: 'Lista della spesa',
    prompt: 'Cosa devo comprare questa settimana?',
  },
  {
    label: 'Meal prep',
    prompt: 'Come organizzo il meal prep di questa settimana?',
  },
];

export function AiChefView({
  recipeCount,
  plannedCount,
  messages,
  onSend,
  onNewChat,
  onApplyAction,
  onDismissAction,
  onOpenRecipeById,
  onGoToPlanner,
  onGoToRecipesSearch,
  onOpenNewRecipe,
}: AiChefViewProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, isLoading]);

  const sendMessage = async (text: string) => {
    const cleanText = text.trim();
    if (!cleanText || isLoading) return;

    setError(null);
    setInput('');
    setIsLoading(true);

    try {
      await onSend(cleanText);
    } catch (err: unknown) {
      setInput(cleanText); // il testo non va perso se l'invio fallisce
      setError(err instanceof ApiError ? err.message : 'Impossibile raggiungere il server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F4F4F2] relative">
      <div className="flex-1 max-w-4xl w-full mx-auto flex flex-col min-h-0 px-5 sm:px-8 pt-6 pb-24 lg:pb-8">
        {messages.length === 0 ? (
          /* ==================== HERO EMPTY STATE — Matches attached Chat screenshot ==================== */
          <div className="flex-1 flex flex-col justify-center max-w-2xl w-full mx-auto py-4">
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                aria-label="Inizia con AI Chef"
                className="w-12 h-12 rounded-full bg-white border border-neutral-200/70 shadow-[0_4px_14px_rgba(15,23,42,0.05)] flex items-center justify-center text-neutral-900 hover:scale-105 transition-transform"
              >
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-neutral-500">
                  IL TUO SOUS-CHEF DIGITALE
                </p>
                <h2 className="font-display text-3xl sm:text-[42px] font-bold tracking-tight text-neutral-900 leading-[1.08]">
                  Cosa cuciniamo oggi?
                </h2>
                <p className="text-sm sm:text-base text-neutral-600 max-w-md leading-relaxed">
                  Dimmi cosa hai in frigo, quanto tempo hai o che sapore cerchi.
                </p>
              </div>

              {/* Suggestion Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => sendMessage(chip.prompt)}
                    className="min-h-[38px] px-4 py-2 rounded-full bg-white/75 hover:bg-white border border-neutral-200/90 text-xs font-medium text-neutral-800 transition-colors whitespace-nowrap"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Floating Pill Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="mt-4 bg-white rounded-full border border-neutral-200/70 shadow-[0_14px_38px_rgba(15,23,42,0.08)] p-2 pl-5 flex items-center gap-3"
              >
                <Sparkles className="w-4 h-4 text-neutral-800 shrink-0" aria-hidden="true" />
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Chiedi una ricetta..."
                  aria-label="Chiedi una ricetta o un piano settimanale"
                  className="flex-1 h-10 text-sm text-neutral-900 placeholder:text-neutral-400 bg-transparent focus:outline-none min-w-0"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  aria-label="Invia richiesta"
                  className="w-10 h-10 rounded-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-35 text-white flex items-center justify-center transition-colors shrink-0"
                >
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
              {error && (
                <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700">
                  {error}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ==================== ACTIVE CONVERSATION STATE ==================== */
          <div className="flex-1 flex flex-col min-h-0 gap-4">
            {/* Compact Top Context Header */}
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-white border border-neutral-200/70 shadow-xs flex items-center justify-center text-neutral-900 shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-wider uppercase text-neutral-500">
                    Il tuo sous-chef digitale
                  </p>
                  <p className="text-xs text-neutral-600 truncate tabular-nums">
                    {recipeCount} ricette nel catalogo · {plannedCount} pasti pianificati
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onGoToPlanner}
                  className="h-9 px-3.5 rounded-full bg-white border border-neutral-200/80 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <span>Vedi Planner</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onNewChat}
                  aria-label="Nuova conversazione"
                  title="Nuova conversazione"
                  className="w-9 h-9 rounded-full bg-white border border-neutral-200/80 text-neutral-600 hover:text-neutral-900 flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Messages Thread */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-4 pr-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] space-y-3 ${
                      msg.role === 'user'
                        ? 'bg-neutral-900 text-white rounded-3xl rounded-br-md px-4 py-3 text-sm'
                        : 'bg-white border border-neutral-200/70 text-neutral-800 rounded-3xl rounded-bl-md p-4 sm:p-5 text-sm shadow-[0_2px_12px_rgba(15,23,42,0.03)]'
                    }`}
                  >
                    <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>

                    {msg.degraded && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2 flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />
                        <span>Assistente AI non disponibile: risposta basata sui dati del tuo ricettario.</span>
                      </p>
                    )}

                    {msg.actions.map((action) => (
                      <ChatActionCard
                        key={action.id}
                        action={action}
                        onApply={() => onApplyAction(msg.id, action.id)}
                        onDismiss={() => onDismissAction(msg.id, action.id)}
                        onOpenRecipe={onOpenRecipeById}
                        onGoToPlanner={onGoToPlanner}
                      />
                    ))}

                    {msg.meta.batchPrepTips.length > 0 && (
                      <div className="rounded-2xl bg-[#F4FBF7] border border-emerald-200/70 p-3.5 space-y-1.5">
                        <p className="text-xs font-bold text-emerald-900">
                          Consigli Meal Prep
                        </p>
                        <ul className="space-y-1 text-xs text-emerald-900/90">
                          {msg.meta.batchPrepTips.map((tip, i) => (
                            <li key={i}>• {tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.meta.warnings.length > 0 && (
                      <details className="text-[11px] text-neutral-500">
                        <summary className="cursor-pointer select-none">
                          {msg.meta.warnings.length} propost{msg.meta.warnings.length === 1 ? 'a scartata' : 'e scartate'} perché non valid{msg.meta.warnings.length === 1 ? 'a' : 'e'}
                        </summary>
                        <ul className="mt-1.5 space-y-0.5">
                          {msg.meta.warnings.map((w, i) => (
                            <li key={i}>• {w}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-white border border-neutral-200/70 rounded-full px-4 py-2.5 flex items-center gap-2 text-xs text-neutral-600 shadow-xs">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-900" aria-hidden="true" />
                    <span>Sto preparando la risposta...</span>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700">
                  {error}
                </div>
              )}
            </div>

            {/* Active Floating Pill Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="bg-white rounded-full border border-neutral-200/70 shadow-[0_10px_30px_rgba(15,23,42,0.07)] p-1.5 pl-4 flex items-center gap-2.5 shrink-0"
            >
              <Sparkles className="w-4 h-4 text-neutral-800 shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Chiedi una ricetta o modifica un giorno..."
                aria-label="Messaggio per AI Chef"
                className="flex-1 h-10 text-sm text-neutral-900 placeholder:text-neutral-400 bg-transparent focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label="Invia messaggio"
                className="w-10 h-10 rounded-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-35 text-white flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Mobile Floating Bottom Dock — matches attached Chat screenshot ("In chat") */}
      <div className="lg:hidden fixed bottom-4 left-4 right-4 z-30 flex items-center justify-center gap-3 pointer-events-none">
        <button
          type="button"
          aria-label="Cerca ricette"
          onClick={onGoToRecipesSearch}
          className="pointer-events-auto min-h-[48px] min-w-[48px] rounded-full bg-white/95 backdrop-blur-md border border-neutral-200/80 shadow-[0_6px_20px_rgba(15,23,42,0.08)] flex items-center justify-center text-neutral-800 active:scale-95 transition-transform"
        >
          <Search className="w-5 h-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => inputRef.current?.focus()}
          className="pointer-events-auto min-h-[48px] px-6 rounded-full bg-white/95 backdrop-blur-md border border-neutral-200/80 shadow-[0_6px_20px_rgba(15,23,42,0.08)] flex items-center justify-center gap-2 text-neutral-900 font-medium text-sm"
        >
          <Sparkles className="w-4 h-4 text-neutral-900 shrink-0" aria-hidden="true" />
          <span>In chat</span>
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
  );
}
