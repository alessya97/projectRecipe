import { Router } from 'express';
import { z } from 'zod';
import { currentUserId } from '../../middleware/session';
import { chatLimiter } from '../../middleware/security';
import * as chat from './chat.service';

export const chatRouter = Router();

const SessionParam = z.object({ sessionId: z.uuid('ID conversazione non valido.') });
const ActionParams = z.object({ messageId: z.uuid(), actionId: z.uuid() });
const Title = z.string().trim().min(1).max(120);

const SendMessageInput = z.object({
  content: z.string().trim().min(1, 'Il messaggio è vuoto.').max(2000, 'Messaggio troppo lungo (max 2000 caratteri).'),
  /** Settimana a cui si riferisce la conversazione: "current" o YYYY-MM-DD. */
  weekStart: z.string().default('current'),
});

chatRouter.get('/sessions', async (req, res) => {
  res.json({ sessions: await chat.listSessions(currentUserId(req)) });
});

chatRouter.post('/sessions', async (req, res) => {
  const { title } = z.object({ title: Title.optional() }).parse(req.body ?? {});
  res.status(201).json(await chat.createSession(currentUserId(req), title));
});

chatRouter.get('/sessions/:sessionId', async (req, res) => {
  const { sessionId } = SessionParam.parse(req.params);
  res.json(await chat.getSession(currentUserId(req), sessionId));
});

chatRouter.patch('/sessions/:sessionId', async (req, res) => {
  const { sessionId } = SessionParam.parse(req.params);
  const { title } = z.object({ title: Title }).parse(req.body);
  res.json(await chat.renameSession(currentUserId(req), sessionId, title));
});

chatRouter.delete('/sessions/:sessionId', async (req, res) => {
  const { sessionId } = SessionParam.parse(req.params);
  await chat.deleteSession(currentUserId(req), sessionId);
  res.status(204).end();
});

chatRouter.post('/sessions/:sessionId/messages', chatLimiter, async (req, res) => {
  const { sessionId } = SessionParam.parse(req.params);
  const { content, weekStart } = SendMessageInput.parse(req.body);
  res.status(201).json(await chat.sendMessage(currentUserId(req), sessionId, content, weekStart));
});

chatRouter.post('/messages/:messageId/actions/:actionId/apply', async (req, res) => {
  const { messageId, actionId } = ActionParams.parse(req.params);
  res.json(await chat.applyAction(currentUserId(req), messageId, actionId));
});

chatRouter.post('/messages/:messageId/actions/:actionId/dismiss', async (req, res) => {
  const { messageId, actionId } = ActionParams.parse(req.params);
  res.json(await chat.dismissAction(currentUserId(req), messageId, actionId));
});
