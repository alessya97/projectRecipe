import { z } from 'zod';

export const StartSessionInput = z
  .object({
    /** Copia le ricette di esempio nel nuovo ricettario ospite. */
    withSampleData: z.boolean().default(true),
  })
  .default({ withSampleData: true });

export const UpdateProfileInput = z
  .object({
    displayName: z.string().trim().min(1).max(80).nullable(),
    dailyCalorieTarget: z.number().int().min(800).max(6000).nullable(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nessun campo da aggiornare.');
