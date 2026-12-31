import { z } from "zod";

/**
 * O corpo de `POST /api/collection`: a Publication e a capa que o User tem
 * (o SKU dela); com `null` ou sem a capa, vale a principal. Com `onOrder`
 * (o Modo compra), a capa entra a caminho.
 */
export const AddToCollectionSchema = z.object({
  publicationId: z.string().min(1).max(64),
  coverSku: z.string().min(1).max(64).nullable().default(null),
  onOrder: z.boolean().default(false),
});

export type AddToCollection = z.output<typeof AddToCollectionSchema>;
