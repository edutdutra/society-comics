import { z } from "zod";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import { PublisherCollectionSchema } from "@/server/schemas/models/publication";

/** Os valores que os filtros da página de Publicações oferecem. */
export const FilterOptionsSchema = z.object({
  /**
   * Em ordem alfabética do nome. `numbered`: se alguma Publication da
   * coleção, na lista, tem número inteiro; sem nenhuma, não há "próximas"
   * para acompanhar.
   */
  publisherCollections: z.array(
    z.object({ code: z.string(), name: z.string(), numbered: z.boolean() }),
  ),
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
 * fica uma por código, com o primeiro nome em ordem alfabética, e é
 * numerada se algum desses números é inteiro (como `search.number`).
 */
export const FilterOptionsFromValuesSchema = z
  .object({
    publisherCollections: distinct(PublisherCollectionSchema),
  })
  .transform((values) => {
    const byName = values.publisherCollections.sort((a, b) =>
      TextUtils.compare(a.name, b.name),
    );
    const byCode = new Map<
      string,
      { code: string; name: string; numbered: boolean }
    >();
    for (const { code, name, number } of byName) {
      const numbered = number !== null && RegexUtils.DIGITS.test(number);
      const known = byCode.get(code);
      if (known) known.numbered ||= numbered;
      else byCode.set(code, { code, name, numbered });
    }
    return { publisherCollections: [...byCode.values()] };
  })
  .pipe(FilterOptionsSchema);

export type FilterOptions = z.output<typeof FilterOptionsSchema>;
