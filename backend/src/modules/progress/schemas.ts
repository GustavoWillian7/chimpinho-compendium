import { z } from 'zod';

export const goalSchema = z.object({
  title: z.string().trim().min(1).max(100),
  period: z.enum(['day', 'week', 'month']),
  objectives: z
    .array(
      z.object({
        metric: z.enum(['cards', 'checklists', 'xp']),
        target: z.number().int().min(1).max(100_000),
      }),
    )
    .min(1)
    .max(3)
    // Duas vezes a mesma métrica seria o mesmo objetivo contado em dobro.
    .refine((list) => new Set(list.map((o) => o.metric)).size === list.length),
});

export const achievementSchema = z.object({
  title: z.string().trim().min(1).max(100),
  metric: z.enum(['cards', 'checklists', 'xp']),
  target: z.number().int().min(1).max(100_000),
});

export type AchievementInput = z.output<typeof achievementSchema>;
export type GoalInput = z.output<typeof goalSchema>;
