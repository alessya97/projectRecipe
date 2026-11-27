/**
 * Client tipizzato delle API Mensa per il frontend.
 *
 * I tipi sono importati (solo come tipi, nessun codice server nel bundle)
 * direttamente dal backend: se un contratto cambia, `npm run lint` segnala
 * subito i punti del frontend da aggiornare.
 *
 * Uso:
 *   import { api, ApiError } from './api/client';
 *   const { items } = await api.recipes.list({ q: 'pasta' });
 */
import type { z } from 'zod';
import type { UserDto } from '../../server/modules/session/session.service';
import type { ChatAction } from '../../server/modules/chat/chat.actions';
import type { ChatMessageDto } from '../../server/modules/chat/chat.service';
import type {
  ApplyMealsInput,
  UpdateSlotInput,
  UpsertSlotInput,
} from '../../server/modules/planner/planner.schemas';
import type { WeekDto } from '../../server/modules/planner/planner.service';
import type { getMealPrepPlan } from '../../server/modules/planner/mealPrep.service';
import type { getShoppingList } from '../../server/modules/planner/shopping.service';
import type { CreateRecipeInput, UpdateRecipeInput } from '../../server/modules/recipes/recipe.schemas';
import type { RecipeDto, scaleRecipe } from '../../server/modules/recipes/recipe.service';

export type { ChatAction, ChatMessageDto, RecipeDto, UserDto, WeekDto };
export type ShoppingListDto = Awaited<ReturnType<typeof getShoppingList>>;
export type MealPrepDto = Awaited<ReturnType<typeof getMealPrepPlan>>;
export type ScaledRecipeDto = Awaited<ReturnType<typeof scaleRecipe>>;
export type RecipeInput = z.input<typeof CreateRecipeInput>;
export type RecipePatch = z.input<typeof UpdateRecipeInput>;

/** Errore normalizzato: stesso formato per tutte le risposte non-2xx. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get isUnauthorized() {
    return this.status === 401;
  }
  /** Errori di campo (400 VALIDATION_ERROR) indicizzati per path, es. "ingredients.0.quantity". */
  get fieldErrors(): Record<string, string> {
    if (this.code !== 'VALIDATION_ERROR' || !Array.isArray(this.details)) return {};
    return Object.fromEntries((this.details as { path: string; message: string }[]).map((d) => [d.path, d.message]));
  }
}

/** Chiamato a ogni 401 (sessione ospite scaduta o assente): l'app ne avvia una nuova. */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  const isBinary = body instanceof Blob;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include', // invia il cookie httpOnly di sessione
      headers:
        body === undefined ? undefined : { 'Content-Type': isBinary ? body.type : 'application/json' },
      body: body === undefined ? undefined : isBinary ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Connessione al server non riuscita. Controlla la rete.');
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    const e = data?.error;
    throw new ApiError(
      res.status,
      e?.code ?? 'UNKNOWN',
      e?.message ?? 'Errore inatteso del server.',
      e?.details,
      e?.requestId,
    );
  }
  return data as T;
}

const qs = (params: Record<string, string | number | boolean | undefined>) => {
  const s = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString();
  return s ? `?${s}` : '';
};

/** "current" oppure YYYY-MM-DD (qualsiasi giorno: il server lo porta al lunedì). */
type Week = 'current' | string;

export const api = {
  /** Accesso libero: riprende il ricettario di questo browser o ne crea uno nuovo. */
  session: {
    start: () => request<{ user: UserDto; created: boolean }>('POST', '/session'),
    me: () => request<{ user: UserDto }>('GET', '/session/me'),
    updateProfile: (patch: { displayName?: string | null; dailyCalorieTarget?: number | null }) =>
      request<{ user: UserDto }>('PATCH', '/session/me', patch),
  },

  images: {
    /** Carica una foto (JPEG/PNG/WebP, max 5 MB) e restituisce l'URL da salvare in `imageUrl`. */
    upload: (file: Blob) => request<{ id: string; url: string }>('POST', '/images', file),
  },

  recipes: {
    list: (
      params: {
        q?: string;
        category?: string;
        tag?: string;
        maxCaloriesPerServing?: number;
        sort?: 'updatedAt' | 'title' | 'calories' | 'prepTime';
        limit?: number;
        offset?: number;
      } = {},
    ) => request<{ items: RecipeDto[]; total: number; limit: number; offset: number }>('GET', `/recipes${qs(params)}`),
    get: (id: string) => request<RecipeDto>('GET', `/recipes/${id}`),
    create: (input: RecipeInput) => request<RecipeDto>('POST', '/recipes', input),
    update: (id: string, patch: RecipePatch) => request<RecipeDto>('PATCH', `/recipes/${id}`, patch),
    remove: (id: string) => request<void>('DELETE', `/recipes/${id}`),
    scale: (id: string, servings: number) => request<ScaledRecipeDto>('GET', `/recipes/${id}/scale${qs({ servings })}`),
    recalculateCalories: (id: string) => request<RecipeDto>('POST', `/recipes/${id}/calories/recalculate`),
  },

  planner: {
    getWeek: (week: Week = 'current') => request<WeekDto>('GET', `/planner/weeks/${week}`),
    setNotes: (week: Week, notes: string | null) => request<WeekDto>('PATCH', `/planner/weeks/${week}`, { notes }),
    clearWeek: (week: Week) => request<WeekDto>('DELETE', `/planner/weeks/${week}`),
    upsertSlot: (week: Week, input: z.input<typeof UpsertSlotInput>) =>
      request<WeekDto>('PUT', `/planner/weeks/${week}/slots`, input),
    updateSlot: (slotId: string, patch: z.input<typeof UpdateSlotInput>) =>
      request<WeekDto>('PATCH', `/planner/slots/${slotId}`, patch),
    removeSlot: (slotId: string) => request<WeekDto>('DELETE', `/planner/slots/${slotId}`),
    applyMeals: (week: Week, input: z.input<typeof ApplyMealsInput>) =>
      request<WeekDto>('POST', `/planner/weeks/${week}/apply`, input),
    shoppingList: (week: Week = 'current') => request<ShoppingListDto>('GET', `/planner/weeks/${week}/shopping-list`),
    setShoppingCheck: (week: Week, itemKey: string, checked: boolean) =>
      request<{ itemKey: string; checked: boolean }>('PUT', `/planner/weeks/${week}/shopping-list/checks`, {
        itemKey,
        checked,
      }),
    mealPrep: (week: Week = 'current') => request<MealPrepDto>('GET', `/planner/weeks/${week}/meal-prep`),
  },

  chat: {
    listSessions: () =>
      request<{ sessions: { id: string; title: string; messageCount: number; createdAt: string; updatedAt: string }[] }>(
        'GET',
        '/chat/sessions',
      ),
    createSession: (title?: string) => request<{ id: string; title: string }>('POST', '/chat/sessions', { title }),
    getSession: (id: string) =>
      request<{ session: { id: string; title: string }; messages: ChatMessageDto[] }>('GET', `/chat/sessions/${id}`),
    deleteSession: (id: string) => request<void>('DELETE', `/chat/sessions/${id}`),
    send: (sessionId: string, content: string, week: Week = 'current') =>
      request<{ userMessage: ChatMessageDto; assistantMessage: ChatMessageDto }>(
        'POST',
        `/chat/sessions/${sessionId}/messages`,
        { content, weekStart: week },
      ),
    applyAction: (messageId: string, actionId: string) =>
      request<{ message: ChatMessageDto; week?: WeekDto; recipe?: RecipeDto }>(
        'POST',
        `/chat/messages/${messageId}/actions/${actionId}/apply`,
      ),
    dismissAction: (messageId: string, actionId: string) =>
      request<{ message: ChatMessageDto }>('POST', `/chat/messages/${messageId}/actions/${actionId}/dismiss`),
  },
};
