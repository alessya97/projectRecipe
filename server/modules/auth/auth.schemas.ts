import { z } from 'zod';

const Email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Email non valida.').max(254));

export const RegisterInput = z.object({
  email: Email,
  password: z
    .string()
    .min(8, 'La password deve avere almeno 8 caratteri.')
    .max(128)
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'La password deve contenere lettere e numeri.'),
  displayName: z.string().trim().min(1).max(80).optional(),
  /** Copia le ricette di esempio nel nuovo account. */
  withSampleData: z.boolean().default(true),
});

export const LoginInput = z.object({
  email: Email,
  password: z.string().min(1).max(128),
});

export const UpdateProfileInput = z
  .object({
    displayName: z.string().trim().min(1).max(80).nullable(),
    dailyCalorieTarget: z.number().int().min(800).max(6000).nullable(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nessun campo da aggiornare.');
