import { ServiceUnavailableError } from "@/server/errors";

const USER_AGENT = "society-comics-importer";
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Busca o HTML de uma página de produto da loja da Panini, com User-Agent
 * próprio. É o último recurso para os atributos que a API não entrega:
 * qualquer falha vira `import_source_unavailable`, e quem chama segue sem
 * a página. Um redirecionamento também é falha: ele levaria aos dados de
 * outro produto ou de uma categoria.
 */
export class PaniniPageClient {
  async fetch(url: string): Promise<string> {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (cause) {
      throw new ServiceUnavailableError(
        "import_source_unavailable",
        `Panini product page request failed: ${url}`,
        { cause, context: { url } },
      );
    }
    if (!response.ok) {
      throw new ServiceUnavailableError(
        "import_source_unavailable",
        `Panini product page answered HTTP ${response.status}: ${url}`,
        { context: { url, status: response.status } },
      );
    }
    return response.text();
  }
}
