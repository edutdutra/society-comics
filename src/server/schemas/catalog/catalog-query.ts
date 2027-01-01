import { z } from "zod";

/**
 * Ordens da lista de Publications (ver `CatalogService`). `added`, pelo
 * último adicionado, só nas listas pessoais.
 */
export const CatalogSortSchema = z.enum(["recent", "title", "number", "added"]);

/**
 * De onde vêm as Publications: o Catalog inteiro ou uma lista pessoal de
 * quem vê (a Collection ou a Wishlist), que mostra um cartão por item.
 */
export const CatalogScopeSchema = z.enum(["catalog", "collection", "wishlist"]);

/**
 * Número de página: a partir de 1. Acima do máximo, o deslocamento no banco
 * (`(página - 1) × 24`) deixaria de ser um inteiro que ele aceita.
 */
export const CatalogPageSchema = z.number().int().min(1).max(100_000);

/** O texto da busca, em caracteres: mais que isso não é uma busca de verdade. */
export const CATALOG_TEXT_MAX_LENGTH = 200;

/** O valor de um filtro de texto: os que existem no Catalog são curtos. */
const FilterValueSchema = z.string().min(1).max(200);

/** O que a página de Publicações, ou de uma lista pessoal, pede ao `CatalogService`. */
export const CatalogQuerySchema = z
  .object({
    scope: CatalogScopeSchema.default("catalog"),
    /** O que a pessoa digitou na busca. Toda palavra precisa casar. */
    text: z.string().max(CATALOG_TEXT_MAX_LENGTH).optional(),
    /** O código da Publisher Collection. */
    publisherCollection: FilterValueSchema.optional(),
    /** Só as pré-vendas. */
    preSale: z.literal(true).optional(),
    /** Só as pendentes. */
    pending: z.literal(true).optional(),
    /**
     * "Tenho / Não tenho": só as Publications de que quem vê tem alguma capa
     * (`true`) ou nenhuma (`false`). Só no Catalog.
     */
    owned: z.boolean().optional(),
    /** "A caminho": só os itens comprados que ainda não chegaram. Só em "Minha coleção". */
    onOrder: z.literal(true).optional(),
    /**
     * "Próxima compra": de cada coleção acompanhada, só o desejo de menor
     * número. Só na Lista de desejos.
     */
    nextPurchase: z.literal(true).optional(),
    sort: CatalogSortSchema,
    page: CatalogPageSchema,
  })
  .refine((query) => query.sort !== "added" || query.scope !== "catalog", {
    path: ["sort"],
    message: "added only sorts a personal list",
  })
  .refine((query) => query.owned === undefined || query.scope === "catalog", {
    path: ["owned"],
    message: "owned only filters the catalog",
  })
  .refine(
    (query) => query.onOrder === undefined || query.scope === "collection",
    { path: ["onOrder"], message: "onOrder only filters the collection" },
  )
  .refine(
    (query) => query.nextPurchase === undefined || query.scope === "wishlist",
    {
      path: ["nextPurchase"],
      message: "nextPurchase only filters the wishlist",
    },
  );

export type CatalogSort = z.output<typeof CatalogSortSchema>;
export type CatalogScope = z.output<typeof CatalogScopeSchema>;
/** As listas pessoais: os escopos com um item de quem vê por linha. */
export type PersonalScope = Exclude<CatalogScope, "catalog">;
export type CatalogQuery = z.output<typeof CatalogQuerySchema>;
export type CatalogQueryInput = z.input<typeof CatalogQuerySchema>;
