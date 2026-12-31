import { z } from "zod";

/**
 * O corpo de `PUT /api/collection/:publicationId/:coverSku/state`: o estado
 * que a capa passa a ter, a caminho (On Order) ou "Tenho" (chegou).
 */
export const SetOnOrderSchema = z.object({
  onOrder: z.boolean(),
});

/**
 * O que a troca de estado de uma capa devolve: o estado de antes. O
 * "Desfazer" repete a troca com ele. `null` quando a capa não está na
 * Collection (saiu em outro aparelho, por exemplo) e nada mudou.
 */
export const OnOrderChangeSchema = z.object({
  previous: z.boolean().nullable(),
});

export type OnOrderChange = z.output<typeof OnOrderChangeSchema>;
