import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";
import {
  ServiceUnavailableError,
  ValidationError,
  validate,
} from "@/server/errors";
import { createLogger } from "@/server/log";

const log = createLogger("panini");

const ENDPOINT = "https://panini.com.br/graphql";
const USER_AGENT = "society-comics-importer";
/** Espera antes de cada nova tentativa: até 2, com 1 s e depois 3 s. */
const RETRY_DELAYS_MS = [1_000, 3_000];
const REQUEST_TIMEOUT_MS = 30_000;

export type GraphqlError = {
  message: string;
  path?: (string | number)[];
};

export type GraphqlResponse<T> = {
  data: T;
  errors: GraphqlError[];
};

/** Um erro de rede ou 5xx, que vale tentar de novo. */
class RetryableError extends Error {}

/**
 * Fala com a API GraphQL pública da Panini, uma requisição por vez, com
 * User-Agent próprio e novas tentativas para erro de rede ou 5xx. Valida
 * `data` com o schema da consulta e devolve os `errors` do GraphQL junto:
 * quem chama decide quais tolerar. Qualquer falha vira
 * `import_source_unavailable`.
 */
export class PaniniGraphqlClient {
  async query<T>(
    query: string,
    variables: Record<string, unknown>,
    schema: z.ZodType<T>,
  ): Promise<GraphqlResponse<T>> {
    const { data, errors } = await this.requestWithRetries(query, variables);
    try {
      return { data: validate(schema, data), errors };
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      throw new ServiceUnavailableError(
        "import_source_unavailable",
        "Panini GraphQL response has an unexpected shape",
        { cause: error, context: { fields: error.fields, errors } },
      );
    }
  }

  private async requestWithRetries(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<GraphqlResponse<unknown>> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.request(query, variables);
      } catch (error) {
        const delay = RETRY_DELAYS_MS[attempt];
        if (!(error instanceof RetryableError) || delay === undefined) {
          throw new ServiceUnavailableError(
            "import_source_unavailable",
            `Panini GraphQL request failed after ${attempt + 1} attempt(s)`,
            { cause: error, context: { attempts: attempt + 1 } },
          );
        }
        log.warn(`nova tentativa em ${delay}ms`, error.message);
        await sleep(delay);
      }
    }
  }

  private async request(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<GraphqlResponse<unknown>> {
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": USER_AGENT,
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (cause) {
      throw new RetryableError(`network error: ${String(cause)}`, { cause });
    }
    if (response.status >= 500) {
      throw new RetryableError(`HTTP ${response.status}`);
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    let text: string;
    try {
      text = await response.text();
    } catch (cause) {
      throw new RetryableError(`network error: ${String(cause)}`, { cause });
    }
    const body = JSON.parse(text) as {
      data?: unknown;
      errors?: GraphqlError[];
    };
    if (!body.data) {
      throw new Error(
        `GraphQL response without data: ${JSON.stringify(body.errors ?? [])}`,
      );
    }
    return { data: body.data, errors: body.errors ?? [] };
  }
}
