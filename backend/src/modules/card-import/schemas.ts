import { z } from 'zod';

// Abaixo do teto de 4,5 MB do corpo de uma função na Vercel.
export const MAX_CARD_IMPORT_BYTES = 4 * 1024 * 1024;
const MAX_CARDS = 20_000;

const side = z.string().trim().min(1).max(10_000);
const title = z.string().trim().min(1).max(255);
const cards = z.array(z.object({ front: side, back: side })).min(1).max(MAX_CARDS);

/** Cartões já lidos dos arquivos (o navegador faz a leitura e manda só o resultado). */
export const importTreeSchema = z.object({
  parentId: z.string().uuid().nullable().default(null),
  dryRun: z.boolean().default(false),
  groups: z
    .array(
      z.object({
        // Tópicos a criar ou reaproveitar, do mais alto para o mais fundo.
        topics: z.array(title).max(8),
        deck: title,
        cards,
      }),
    )
    .min(1)
    .max(500),
});

export const importDeckSchema = z.object({
  dryRun: z.boolean().default(false),
  cards,
});

export type ImportTree = z.output<typeof importTreeSchema>;
export type ImportCard = { front: string; back: string };
