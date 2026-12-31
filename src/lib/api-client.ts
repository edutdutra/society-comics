import { z } from "zod";
import { ERROR_CODES, type ErrorCode } from "@/server/errors";

/**
 * O corpo de uma resposta de erro da API: só o código interessa, a
 * mensagem é para quem desenvolve. Um código que o front não conhece vira
 * o erro genérico.
 */
const ErrorBodySchema = z.object({
  error: z.object({ code: z.enum(ERROR_CODES).catch("internal_error") }),
});

/** Uma chamada à API que não deu certo, com o código para o front traduzir. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    options?: { cause?: unknown },
  ) {
    super(`API request failed: ${code}`, options);
    this.name = "ApiError";
  }
}

/**
 * As ações do front na API (`/api/*`). Toda falha, inclusive de rede ou
 * uma resposta fora do formato, chega como `ApiError`.
 */
export class ApiClient {
  /** `POST`, com `body` em JSON quando houver. */
  static async post<S extends z.ZodType>(
    path: string,
    schema: S,
    body?: unknown,
  ): Promise<z.output<S>> {
    const init: RequestInit = { method: "POST" };
    if (body !== undefined) {
      init.headers = { "content-type": "application/json" };
      init.body = JSON.stringify(body);
    }
    return ApiClient.request(path, init, schema);
  }

  /** `PUT`, com `body` em JSON. */
  static async put<S extends z.ZodType>(
    path: string,
    schema: S,
    body: unknown,
  ): Promise<z.output<S>> {
    const init: RequestInit = {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    };
    return ApiClient.request(path, init, schema);
  }

  static async delete<S extends z.ZodType>(
    path: string,
    schema: S,
  ): Promise<z.output<S>> {
    return ApiClient.request(path, { method: "DELETE" }, schema);
  }

  private static async request<S extends z.ZodType>(
    path: string,
    init: RequestInit,
    schema: S,
  ): Promise<z.output<S>> {
    let response: Response;
    try {
      response = await fetch(`/api${path}`, init);
    } catch (error) {
      throw new ApiError("internal_error", { cause: error });
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const code = ErrorBodySchema.safeParse(body).data?.error.code;
      throw new ApiError(code ?? "internal_error");
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("internal_error", { cause: parsed.error });
    }
    return parsed.data;
  }
}
