import { z } from "zod";

/** O corpo de `POST /api/collection`: a Publication cuja capa principal o User tem. */
export const AddToCollectionSchema = z.object({
  publicationId: z.string().min(1).max(64),
});

export type AddToCollection = z.output<typeof AddToCollectionSchema>;
