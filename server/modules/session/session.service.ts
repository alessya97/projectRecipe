import type { z } from 'zod';
import type { User } from '../../generated/prisma/client';
import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { seedSampleData } from '../recipes/sampleRecipes';
import type { UpdateProfileInput } from './session.schemas';

export function toUserDto(u: User) {
  return {
    id: u.id,
    displayName: u.displayName,
    dailyCalorieTarget: u.dailyCalorieTarget,
    createdAt: u.createdAt.toISOString(),
  };
}
export type UserDto = ReturnType<typeof toUserDto>;

/** Utente della sessione, se esiste ancora (es. dopo un reset del DB non esiste più). */
export async function findUser(userId: string): Promise<UserDto | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user ? toUserDto(user) : null;
}

/** Nuovo ricettario ospite, di norma già popolato con le ricette di esempio. */
export async function createGuest(withSampleData: boolean): Promise<UserDto> {
  const user = await prisma.$transaction(
    async (tx) => {
      const created = await tx.user.create({ data: {} });
      if (withSampleData) await seedSampleData(tx, created.id);
      return created;
    },
    { timeout: 15_000 },
  );
  return toUserDto(user);
}

export async function getProfile(userId: string): Promise<UserDto> {
  const user = await findUser(userId);
  if (!user) throw notFound('Utente');
  return user;
}

export async function updateProfile(userId: string, input: z.infer<typeof UpdateProfileInput>): Promise<UserDto> {
  const user = await prisma.user.update({ where: { id: userId }, data: input });
  return toUserDto(user);
}
