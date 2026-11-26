import { z } from 'zod';
import type { ChatMessage, Prisma } from '../../generated/prisma/client';
import { AppError, conflict, notFound } from '../../lib/errors';
import { prisma, type Db } from '../../lib/prisma';
import { dayIndexOf, parseWeekParam } from '../../lib/week';
import { logger } from '../../lib/logger';
import { getMealPrepPlan } from '../planner/mealPrep.service';
import { applyMeals, getWeek } from '../planner/planner.service';
import { getShoppingList } from '../planner/shopping.service';
import { createRecipe, recipeInclude, updateRecipe } from '../recipes/recipe.service';
import { buildActions, ChatActions, ProposalSchema, type ChatAction } from './chat.actions';
import { answer } from './engine/assistant';

const MessageMeta = z.object({
  batchPrepTips: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  usesExternalIdeas: z.boolean().default(false),
  fallbackReason: z.string().nullable().default(null),
});

export function toMessageDto(m: ChatMessage) {
  return {
    id: m.id,
    sessionId: m.sessionId,
    role: m.role,
    content: m.content,
    actions: ChatActions.catch([]).parse(m.actions),
    meta: MessageMeta.catch(MessageMeta.parse({})).parse(m.meta),
    degraded: m.degraded,
    createdAt: m.createdAt.toISOString(),
  };
}
export type ChatMessageDto = ReturnType<typeof toMessageDto>;

// ---------------------------------------------------------------------------
// Sessioni
// ---------------------------------------------------------------------------

const DEFAULT_TITLE = 'Nuova conversazione';

export async function listSessions(userId: string) {
  const sessions = await prisma.chatSession.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    include: { _count: { select: { messages: true } } },
    take: 100,
  });
  return sessions.map((s) => ({
    id: s.id,
    title: s.title,
    messageCount: s._count.messages,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));
}

export async function createSession(userId: string, title?: string) {
  const s = await prisma.chatSession.create({ data: { userId, title: title ?? DEFAULT_TITLE } });
  return { id: s.id, title: s.title, messageCount: 0, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() };
}

async function findSession(userId: string, sessionId: string) {
  const s = await prisma.chatSession.findFirst({ where: { id: sessionId, userId } });
  if (!s) throw notFound('Conversazione');
  return s;
}

export async function getSession(userId: string, sessionId: string) {
  const s = await findSession(userId, sessionId);
  const messages = await prisma.chatMessage.findMany({
    where: { sessionId, userId },
    orderBy: { createdAt: 'asc' },
  });
  return {
    session: { id: s.id, title: s.title, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() },
    messages: messages.map(toMessageDto),
  };
}

export async function renameSession(userId: string, sessionId: string, title: string) {
  await findSession(userId, sessionId);
  await prisma.chatSession.update({ where: { id: sessionId }, data: { title } });
  return getSession(userId, sessionId);
}

export async function deleteSession(userId: string, sessionId: string) {
  const { count } = await prisma.chatSession.deleteMany({ where: { id: sessionId, userId } });
  if (count === 0) throw notFound('Conversazione');
}

// ---------------------------------------------------------------------------
// Invio messaggio → assistente locale → azioni validate
// ---------------------------------------------------------------------------

export async function sendMessage(userId: string, sessionId: string, content: string, weekParam: string) {
  const session = await findSession(userId, sessionId);
  const weekStart = parseWeekParam(weekParam);

  const userMessage = await prisma.chatMessage.create({ data: { userId, sessionId, role: 'user', content } });
  if (session.title === DEFAULT_TITLE) {
    await prisma.chatSession.update({ where: { id: sessionId }, data: { title: content.slice(0, 60) } });
  }

  const [recipes, week] = await Promise.all([
    prisma.recipe.findMany({ where: { userId }, include: recipeInclude, orderBy: { updatedAt: 'desc' } }),
    getWeek(userId, weekStart),
  ]);

  // Motore locale: lavora solo sui dati dell'utente, nessun servizio esterno.
  const started = Date.now();
  const { intent, proposal } = await answer(content, {
    recipes,
    week,
    loadShoppingList: () => getShoppingList(userId, weekStart),
    loadMealPrep: () => getMealPrepPlan(userId, weekStart),
  });
  // Stessa validazione di qualunque proposta: schema + proprietà delle ricette.
  const { actions, warnings } = buildActions(ProposalSchema.parse(proposal), { weekStart: week.weekStart, recipes });
  logger.info('assistant_reply', { intent, actions: actions.length, ms: Date.now() - started });

  const meta: z.infer<typeof MessageMeta> = {
    batchPrepTips: proposal.batchPrepTips ?? [],
    warnings,
    usesExternalIdeas: false,
    fallbackReason: null,
  };

  const assistantMessage = await prisma.chatMessage.create({
    data: {
      userId,
      sessionId,
      role: 'assistant',
      content: proposal.reply,
      actions: actions as unknown as Prisma.InputJsonValue,
      meta,
    },
  });
  await prisma.chatSession.update({ where: { id: sessionId }, data: { updatedAt: new Date() } });

  return { userMessage: toMessageDto(userMessage), assistantMessage: toMessageDto(assistantMessage) };
}

// ---------------------------------------------------------------------------
// Applicazione / rifiuto di un'azione proposta
// ---------------------------------------------------------------------------

async function loadAction(db: Db, userId: string, messageId: string, actionId: string) {
  const message = await db.chatMessage.findFirst({ where: { id: messageId, userId, role: 'assistant' } });
  if (!message) throw notFound('Messaggio');
  const actions = ChatActions.parse(message.actions);
  const action = actions.find((a) => a.id === actionId);
  if (!action) throw notFound('Azione');
  if (action.status !== 'pending') {
    throw conflict(action.status === 'applied' ? 'Azione già applicata.' : 'Azione già scartata.');
  }
  return { message, actions, action };
}

/**
 * Salva il nuovo stato delle azioni solo se nessun'altra richiesta le ha
 * modificate nel frattempo (lock ottimistico sul JSON): evita che un doppio
 * click applichi due volte lo stesso piano.
 */
async function saveActionStatus(db: Db, message: ChatMessage, actions: ChatAction[]) {
  const { count } = await db.chatMessage.updateMany({
    where: { id: message.id, actions: { equals: message.actions as Prisma.InputJsonValue } },
    data: { actions: actions as unknown as Prisma.InputJsonValue },
  });
  if (count === 0) throw conflict('Azione modificata da un’altra richiesta. Ricarica la conversazione.');
  return toMessageDto({ ...message, actions: actions as unknown as Prisma.JsonValue });
}

export async function applyAction(userId: string, messageId: string, actionId: string) {
  return prisma.$transaction(
    async (tx) => {
      const { message, actions, action } = await loadAction(tx, userId, messageId, actionId);
      let result: Record<string, unknown> = {};

      switch (action.type) {
        case 'apply_weekly_plan': {
          const week = await applyMeals(
            userId,
            parseWeekParam(action.weekStart),
            {
              replaceExisting: action.replaceExisting,
              meals: action.meals.map((m) => ({
                day: m.day,
                mealType: m.mealType,
                recipeId: m.recipeId,
                servings: m.servings,
                notes: m.notes,
              })),
            },
            tx,
          );
          result = { week };
          break;
        }
        case 'update_plan_slot': {
          const weekStart = parseWeekParam(action.weekStart);
          if (action.operation === 'remove') {
            const plan = await tx.mealPlan.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
            if (plan) {
              await tx.mealPlanSlot.deleteMany({
                where: { mealPlanId: plan.id, userId, dayIndex: dayIndexOf(action.day), mealType: action.mealType },
              });
            }
            result = { week: await getWeek(userId, weekStart, tx) };
          } else {
            const week = await applyMeals(
              userId,
              weekStart,
              {
                replaceExisting: false,
                meals: [
                  {
                    day: action.day,
                    mealType: action.mealType,
                    recipeId: action.recipeId!,
                    servings: action.servings ?? 1,
                    notes: action.notes,
                  },
                ],
              },
              tx,
            );
            result = { week };
          }
          break;
        }
        case 'suggest_ingredient_or_recipe_adjustment': {
          if (action.target === 'new_recipe') {
            result = { recipe: await createRecipe(userId, action.draft!, tx) };
          } else {
            const current = await tx.recipe.findFirst({
              where: { id: action.recipeId!, userId },
              select: { updatedAt: true },
            });
            if (!current) throw notFound('Ricetta');
            if (current.updatedAt.toISOString() !== action.basedOnUpdatedAt) {
              throw new AppError(
                409,
                'STALE_SUGGESTION',
                'La ricetta è stata modificata dopo il suggerimento. Chiedi di nuovo all’assistente.',
              );
            }
            result = {
              recipe: await updateRecipe(userId, action.recipeId!, { ingredients: action.proposedIngredients! }, tx),
            };
          }
          break;
        }
      }

      const next = actions.map((a) =>
        a.id === actionId ? { ...a, status: 'applied' as const, appliedAt: new Date().toISOString() } : a,
      );
      const updatedMessage = await saveActionStatus(tx, message, next);
      return { message: updatedMessage, ...result };
    },
    { timeout: 15_000 },
  );
}

export async function dismissAction(userId: string, messageId: string, actionId: string) {
  return prisma.$transaction(async (tx) => {
    const { message, actions } = await loadAction(tx, userId, messageId, actionId);
    const next = actions.map((a) => (a.id === actionId ? { ...a, status: 'dismissed' as const } : a));
    return { message: await saveActionStatus(tx, message, next) };
  });
}
