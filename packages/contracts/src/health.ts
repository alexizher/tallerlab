import { z } from 'zod';

export const healthResponse = z.object({
  status: z.literal('ok'),
  database: z.literal('ok'),
  version: z.string(),
  commit: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponse>;
