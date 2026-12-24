import { z } from "zod";

/**
 * O resultado de um Backfill (ver GLOSSARY.md): o que a fonte completou e
 * o que continua faltando. Os campos são os nomes de `missingFields`.
 */
export const BackfillResultSchema = z.object({
  /** Os campos que faltavam e foram completados agora. */
  filled: z.array(z.string()),
  /** Quantas capas de Variants sem capa foram completadas agora. */
  variantCovers: z.number().int().nonnegative(),
  /** Os campos que continuam faltando. */
  missingFields: z.array(z.string()),
});

export type BackfillResult = z.output<typeof BackfillResultSchema>;
