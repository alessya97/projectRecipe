import { Router, type Response } from 'express';
import {
  currentUserId,
  requireAuth,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken,
} from '../../middleware/auth';
import { authLimiter } from '../../middleware/security';
import { LoginInput, RegisterInput, UpdateProfileInput } from './auth.schemas';
import * as auth from './auth.service';

export const authRouter = Router();

function startSession(res: Response, userId: string) {
  res.cookie(SESSION_COOKIE, signSessionToken(userId), sessionCookieOptions());
}

authRouter.post('/register', authLimiter, async (req, res) => {
  const user = await auth.register(RegisterInput.parse(req.body));
  startSession(res, user.id);
  res.status(201).json({ user });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const user = await auth.login(LoginInput.parse(req.body));
  startSession(res, user.id);
  res.json({ user });
});

authRouter.post('/logout', (_req, res) => {
  const { maxAge: _ignored, ...opts } = sessionCookieOptions();
  res.clearCookie(SESSION_COOKIE, opts);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await auth.getProfile(currentUserId(req)) });
});

authRouter.patch('/me', requireAuth, async (req, res) => {
  res.json({ user: await auth.updateProfile(currentUserId(req), UpdateProfileInput.parse(req.body)) });
});

authRouter.delete('/me', requireAuth, async (req, res) => {
  await auth.deleteAccount(currentUserId(req));
  const { maxAge: _ignored, ...opts } = sessionCookieOptions();
  res.clearCookie(SESSION_COOKIE, opts);
  res.status(204).end();
});
