import { z } from "zod";

/**
 * Quais números de uma coleção acompanhada entram na Wishlist: todos os
 * que faltam, ou só os depois do maior número que a pessoa tem.
 */
export const FollowScopeSchema = z.enum(["all", "next"]);

/** O corpo de `POST /api/followed-collections`: a Publisher Collection, pelo código, e os números que entram. */
export const FollowCollectionSchema = z.object({
  code: z.string().min(1).max(64),
  scope: FollowScopeSchema,
});

/**
 * A Publisher Collection que uma escrita na Collection sugere acompanhar:
 * quem marcou já tem pelo menos duas Publications dela e não a acompanha.
 */
export const SuggestFollowSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
});

/** O que acompanhar devolve: quantos desejos entraram na Wishlist. */
export const FollowResultSchema = z.object({
  wishesAdded: z.number().int().nonnegative(),
});

/** O que deixar de acompanhar devolve. */
export const UnfollowResultSchema = z.object({ ok: z.literal(true) });

export type FollowScope = z.output<typeof FollowScopeSchema>;
export type SuggestFollow = z.output<typeof SuggestFollowSchema>;
export type FollowResult = z.output<typeof FollowResultSchema>;
export type UnfollowResult = z.output<typeof UnfollowResultSchema>;
