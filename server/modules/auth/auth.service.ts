import bcrypt from 'bcryptjs';
import type { z } from 'zod';
import type { User } from '../../generated/prisma/client';
import { AppError, conflict, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { seedSampleData } from '../recipes/sampleRecipes';
import type { LoginInput, RegisterInput, UpdateProfileInput } from './auth.schemas';

const BCRYPT_ROUNDS = 12;

/** Hash fittizio: il login con email inesistente impiega lo stesso tempo (no user enumeration). */
const DUMMY_HASH = bcrypt.hashSync('timing-attack-protection', BCRYPT_ROUNDS);

export function toUserDto(u: User) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    dailyCalorieTarget: u.dailyCalorieTarget,
    createdAt: u.createdAt.toISOString(),
  };
}
export type UserDto = ReturnType<typeof toUserDto>;

export async function register(input: z.infer<typeof RegisterInput>): Promise<UserDto> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict('Esiste già un account con questa email.');

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.$transaction(
    async (tx) => {
      const created = await tx.user.create({
        data: { email: input.email, passwordHash, displayName: input.displayName ?? null },
      });
      if (input.withSampleData) await seedSampleData(tx, created.id);
      return created;
    },
    { timeout: 15_000 },
  );
  return toUserDto(user);
}

export async function login(input: z.infer<typeof LoginInput>): Promise<UserDto> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    // Messaggio identico per email e password errate.
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email o password non corrette.');
  }
  return toUserDto(user);
}

export async function getProfile(userId: string): Promise<UserDto> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('Utente');
  return toUserDto(user);
}

export async function updateProfile(userId: string, input: z.infer<typeof UpdateProfileInput>): Promise<UserDto> {
  const user = await prisma.user.update({ where: { id: userId }, data: input });
  return toUserDto(user);
}

export async function deleteAccount(userId: string): Promise<void> {
  // Cascade: ricette, piani, slot, chat vengono eliminati dal database.
  await prisma.user.delete({ where: { id: userId } });
}
