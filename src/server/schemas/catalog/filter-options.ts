import { z } from "zod";

/** Os valores que os filtros da página de Publicações oferecem. */
export const FilterOptionsSchema = z.object({
  publisherCollections: z.array(
    z.object({ code: z.string(), name: z.string() }),
  ),
  /** Do mais novo para o mais velho. */
  years: z.array(z.number().int()),
  bindings: z.array(z.string()),
  editorials: z.array(z.string()),
});

/** Compara textos como uma pessoa: acentos e caixa não mandam na ordem. */
const collator = new Intl.Collator("pt-BR");

const DistinctSchema = z.array(z.object({ _id: z.string() }));

/**
 * Do resultado da consulta (os valores distintos de cada campo, um grupo
 * por valor) para as opções dos filtros, em ordem alfabética.
 */
export const FilterOptionsFromResultSchema = z
  .object({
    publisherCollections: z.array(
      z.object({ _id: z.string(), name: z.string() }),
    ),
    years: DistinctSchema,
    bindings: DistinctSchema,
    editorials: DistinctSchema,
  })
  .transform((result) => ({
    publisherCollections: result.publisherCollections
      .map((group) => ({ code: group._id, name: group.name }))
      .sort((a, b) => collator.compare(a.name, b.name)),
    years: result.years.map((group) => Number(group._id)).sort((a, b) => b - a),
    bindings: alphabetical(result.bindings),
    editorials: alphabetical(result.editorials),
  }))
  .pipe(FilterOptionsSchema);

function alphabetical(groups: z.output<typeof DistinctSchema>): string[] {
  return groups.map((group) => group._id).sort(collator.compare);
}

export type FilterOptions = z.output<typeof FilterOptionsSchema>;
