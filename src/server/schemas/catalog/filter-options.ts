import { z } from "zod";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import { PublisherCollectionSchema } from "@/server/schemas/models/publication";

/** Os valores que os filtros da página de Publicações oferecem. */
export const FilterOptionsSchema = z.object({
  /**
   * Em ordem alfabética do nome; na Lista de desejos, as acompanhadas
   * primeiro. `numbered`: se alguma Publication da coleção, na lista, tem
   * número inteiro; sem nenhuma, não há "próximas" para acompanhar.
   * `followed`: se quem vê acompanha a coleção.
   */
  publisherCollections: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      numbered: z.boolean(),
      followed: z.boolean(),
    }),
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
 * numerada se algum desses números é inteiro (como `search.number`). As
 * acompanhadas (`followed`, os códigos) vão primeiro com `followedFirst`.
 */
export const FilterOptionsFromValuesSchema = z
  .object({
    publisherCollections: distinct(PublisherCollectionSchema),
    followed: z.array(z.string()),
    followedFirst: z.boolean(),
  })
  .transform((values) => {
    const byName = values.publisherCollections.sort((a, b) =>
      TextUtils.compare(a.name, b.name),
    );
    const followed = new Set(values.followed);
    const byCode = new Map<
      string,
      { code: string; name: string; numbered: boolean; followed: boolean }
    >();
    for (const { code, name, number } of byName) {
      const numbered = number !== null && RegexUtils.DIGITS.test(number);
      const known = byCode.get(code);
      if (known) known.numbered ||= numbered;
      else {
        byCode.set(code, {
          code,
          name,
          numbered,
          followed: followed.has(code),
        });
      }
    }
    const options = [...byCode.values()];
    // estável: cada grupo continua em ordem alfabética
    if (values.followedFirst) {
      options.sort((a, b) => Number(b.followed) - Number(a.followed));
    }
    return { publisherCollections: options };
  })
  .pipe(FilterOptionsSchema);

export type FilterOptions = z.output<typeof FilterOptionsSchema>;
