import { Router } from 'express';
import {
  currentUserId,
  readSessionUserId,
  requireSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken,
} from '../../middleware/session';
import { sessionLimiter } from '../../middleware/security';
import { StartSessionInput, UpdateProfileInput } from './session.schemas';
import * as session from './session.service';

export const sessionRouter = Router();

/**
 * Avvio dell'app. Se il browser ha già un ricettario lo riprende (e rinnova
 * il cookie), altrimenti ne crea uno nuovo. Nessuna credenziale richiesta.
 */
sessionRouter.post('/', sessionLimiter, async (req, res) => {
  const existingId = readSessionUserId(req);
  const existing = existingId ? await session.findUser(existingId) : null;
  const user = existing ?? (await session.createGuest(StartSessionInput.parse(req.body ?? undefined).withSampleData));
  res.cookie(SESSION_COOKIE, signSessionToken(user.id), sessionCookieOptions());
  res.status(existing ? 200 : 201).json({ user, created: !existing });
});

sessionRouter.get('/me', requireSession, async (req, res) => {
  res.json({ user: await session.getProfile(currentUserId(req)) });
});

sessionRouter.patch('/me', requireSession, async (req, res) => {
  res.json({ user: await session.updateProfile(currentUserId(req), UpdateProfileInput.parse(req.body)) });
});
