import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";
import { IssueRefSchema } from "@/server/schemas/models/issue";

/** Um preço em centavos. */
export const PriceSchema = z.object({
  cents: z.number().int().nonnegative(),
  currency: z.literal("BRL"),
});

/** Um preço visto na fonte, numa data. A lista cresce com as atualizações. */
export const PriceEntrySchema = PriceSchema.extend({
  seenAt: z.date(),
});

/** Publisher Collection (ex.: "A Saga do Batman"). Não é Series nem a Collection de um usuário. */
export const PublisherCollectionSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  /** Número da Publication na Publisher Collection. */
  number: z.string().min(1).nullable(),
});

/**
 * O produto da loja que forneceu os dados da Publication. `name` + `code` é
 * único: uma reimpressão e uma capa variante têm o mesmo `code` da
 * Publication.
 */
export const PublicationSourceSchema = z.object({
  name: z.string().min(1),
  /** Código-base: o SKU sem sufixo de capa variante ou de reimpressão. */
  code: z.string().min(1),
  /** O SKU do produto que forneceu os dados (o da capa principal, se conhecida). */
  sku: z.string().min(1),
  /**
   * O que é o produto que forneceu os dados: a capa principal, uma
   * reimpressão ou uma capa variante. Com `variant`, a capa principal
   * assume a Publication quando chegar.
   */
  kind: z.enum(["regular", "variant", "reprint"]),
  /** Endereço completo do produto na loja. */
  url: z.url(),
});

/** Variant: outra capa da Publication, com o mesmo conteúdo (ver GLOSSARY.md). */
export const VariantSchema = z.object({
  sku: z.string().min(1),
  coverUrl: z.url().nullable(),
});

/** "Conteúdo original" da fonte, já sem HTML, e os trechos não interpretados. */
export const OriginalContentSchema = z.object({
  text: z.string().nullable(),
  unparsed: z.array(z.string()),
});

/**
 * Campos de busca, derivados do próprio documento pelo repositório a cada
 * escrita (ADR 0005). Quem grava a Publication nunca os informa.
 */
export const PublicationSearchSchema = z.object({
  /** As palavras do título, comparáveis e separadas por espaço. */
  title: z.string(),
  /**
   * Para a ordem por número: as palavras do nome da Publisher Collection,
   * como em `title`. Sem coleção, as do título, para a Publication ficar
   * entre as coleções como se fosse a única da sua.
   */
  collection: z.string(),
  /** O número na Publisher Collection como inteiro; `null` sem número ou se não é um. */
  number: z.number().int().nullable(),
  /**
   * As palavras comparáveis, sem repetição, do título, do nome e do número
   * da Publisher Collection, dos autores e das Series reunidas, mais o ISBN.
   */
  terms: z.array(z.string().min(1)),
});

/** Publication: um produto físico lançado no Brasil (ver GLOSSARY.md). */
export const PublicationSchema = BaseDocumentSchema.extend({
  source: PublicationSourceSchema,
  publisherCollection: PublisherCollectionSchema.nullable(),
  /** Só o da capa principal. */
  isbn: z.string().min(1).nullable(),
  title: z.string().min(1),
  pages: z.number().int().positive().nullable(),
  binding: z.string().min(1).nullable(),
  releaseDate: z.iso.date().nullable(),
  authors: z.array(z.string().min(1)),
  editorial: z.string().min(1).nullable(),
  isPreSale: z.boolean(),
  /** Endereço da capa principal no site da fonte; nunca uma cópia da imagem. */
  coverUrl: z.url().nullable(),
  /** As outras capas, na ordem em que chegaram. Nunca repete um SKU nem contém `source.sku`. */
  variants: z.array(VariantSchema),
  prices: z.array(PriceEntrySchema),
  /** As Issues que a Publication reúne, na ordem do "Conteúdo original", sem repetição. */
  contents: z.array(IssueRefSchema),
  originalContent: OriginalContentSchema,
  /** Pending Publication: o "Conteúdo original" não foi interpretado por inteiro, ou não tem nenhuma Issue. */
  pending: z.boolean(),
  /** Campos que a fonte não entregou. */
  missingFields: z.array(z.string()),
  search: PublicationSearchSchema,
});

export type Publication = z.infer<typeof PublicationSchema>;
export type PriceEntry = z.infer<typeof PriceEntrySchema>;
export type Variant = z.infer<typeof VariantSchema>;
export type PublicationSearch = z.infer<typeof PublicationSearchSchema>;
