import { RegexUtils } from "@/lib/regex-utils";
import type { CatalogQuery } from "@/server/services/catalog/catalog-service";

/** Os parâmetros do endereço, como o Next os entrega à página. */
export type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Os parâmetros do endereço da página de Publicações, em português, e a
 * tradução deles para a `CatalogQuery`. Um parâmetro inválido é ignorado,
 * nunca vira erro.
 */
export class CatalogParams {
  static readonly PAGE = "pagina";

  /**
   * Acima disto, a página é tratada como inválida: o deslocamento no banco
   * (`(página - 1) × 24`) precisa continuar sendo um inteiro que ele aceita.
   */
  private static readonly MAX_PAGE = 100_000;

  static toQuery(params: SearchParams): CatalogQuery {
    return { sort: "recent", page: CatalogParams.readPage(params) };
  }

  /** O endereço da mesma lista, na página `page`; a primeira não leva o parâmetro. */
  static pageHref(params: SearchParams, page: number): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === CatalogParams.PAGE || value === undefined) continue;
      for (const item of [value].flat()) search.append(key, item);
    }
    if (page > 1) search.set(CatalogParams.PAGE, String(page));
    const query = search.toString();
    if (!query) return "/";
    return `/?${query}`;
  }

  private static readPage(params: SearchParams): number {
    const value = params[CatalogParams.PAGE];
    if (typeof value !== "string" || !RegexUtils.POSITIVE_INTEGER.test(value)) {
      return 1;
    }
    const page = Number(value);
    if (page > CatalogParams.MAX_PAGE) return 1;
    return page;
  }
}
