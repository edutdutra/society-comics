import { z } from "zod";
import { TextUtils } from "@/lib/text-utils";
import { PublisherCollectionSchema } from "@/server/schemas/models/publication";

/** Os valores que os filtros da página de Publicações oferecem. */
export const FilterOptionsSchema = z.object({
  /** Em ordem alfabética do nome. */
  publisherCollections: z.array(
    z.object({ code: z.string(), name: z.string() }),
  ),
  /** Do mais novo para o mais velho. */
  years: z.array(z.number().int()),
  /** Em ordem alfabética, como `editorials`. */
  bindings: z.array(z.string()),
  editorials: z.array(z.string()),
});

/** Os valores distintos de um campo; o de quem não o tem vem `null`. */
const distinct = <T extends z.ZodType>(value: T) =>
  z
    .array(value.nullable())
    .transform((values) =>
      values.filter((item): item is NonNullable<typeof item> => item !== null),
    );

/**
 * Dos valores distintos de cada campo nas Publications para as opções dos
 * filtros. A mesma Publisher Collection aparece com cada número que tem:
 * fica uma por código, com o primeiro nome em ordem alfabética.
 */
export const FilterOptionsFromValuesSchema = z
  .object({
    publisherCollections: distinct(PublisherCollectionSchema),
    releaseDates: distinct(z.string()),
    bindings: distinct(z.string()),
    editorials: distinct(z.string()),
  })
  .transform((values) => {
    const byName = values.publisherCollections.sort((a, b) =>
      TextUtils.compare(a.name, b.name),
    );
    const byCode = new Map<string, { code: string; name: string }>();
    for (const { code, name } of byName) {
      if (!byCode.has(code)) byCode.set(code, { code, name });
    }
    const years = values.releaseDates.map((date) => Number(date.slice(0, 4)));
    return {
      publisherCollections: [...byCode.values()],
      years: [...new Set(years)].sort((a, b) => b - a),
      bindings: values.bindings.sort(TextUtils.compare),
      editorials: values.editorials.sort(TextUtils.compare),
    };
  })
  .pipe(FilterOptionsSchema);

export type FilterOptions = z.output<typeof FilterOptionsSchema>;
