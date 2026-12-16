import { z } from "zod";

/**
 * Respostas da API GraphQL da Panini, só com o que o importador lê. São
 * tolerantes de propósito: um campo opcional ausente não derruba a
 * importação; quem decide o que falta é o `PaniniImporterService.toRecord`.
 */

/** Um atributo de `custom_attributesV2`: valor simples ou opções escolhidas. */
export const PaniniAttributeSchema = z.object({
  code: z.string(),
  value: z.string().nullish(),
  selected_options: z.array(z.object({ label: z.string() })).nullish(),
});

export const PaniniProductSchema = z.object({
  sku: z.string(),
  name: z.string(),
  url_key: z.string(),
  price_range: z
    .object({
      minimum_price: z
        .object({
          regular_price: z
            .object({
              value: z.number().nullish(),
              currency: z.string().nullish(),
            })
            .nullish(),
        })
        .nullish(),
    })
    .nullish(),
  /** `null` quando a Panini falha ao montar os atributos do produto. */
  custom_attributesV2: z
    .object({ items: z.array(PaniniAttributeSchema) })
    .nullable(),
});

export const PaniniProductsResponseSchema = z.object({
  products: z.object({ items: z.array(PaniniProductSchema) }),
});

/** Uma parte de `custom_attributesV2`; `null` quando a Panini falhou ao montá-la. */
const PaniniAttributePartSchema = z
  .object({ items: z.array(PaniniAttributeSchema) })
  .nullable();

/** Os atributos de cada produto em partes, cada uma num alias (`part0`, `part1`…). */
export const PaniniAttributePartsResponseSchema = z.object({
  products: z.object({
    items: z.array(
      z.object({ sku: z.string() }).catchall(PaniniAttributePartSchema),
    ),
  }),
});

/** O que o `route(url:)` diz de um caminho; `null` quando ele não existe. */
export const PaniniRouteResponseSchema = z.object({
  route: z
    .object({
      type: z.string().nullable(),
      relative_url: z.string().nullable(),
      redirect_code: z.number(),
      sku: z.string().optional(),
      id: z.number().optional(),
    })
    .nullable(),
});

export type PaniniAttribute = z.infer<typeof PaniniAttributeSchema>;
export type PaniniProduct = z.infer<typeof PaniniProductSchema>;
export type PaniniRoute = z.infer<typeof PaniniRouteResponseSchema>["route"];
