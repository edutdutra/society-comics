import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { AppError, type ErrorBody, ValidationError } from "@/server/errors";
import { createLogger } from "@/server/log";

const log = createLogger("api");

function requestIdOf(c: Context): string | undefined {
  return c.get("requestId");
}

/**
 * Ponto único que transforma erros em resposta HTTP.
 * - AppError: status e código do próprio erro.
 * - Qualquer outro: bug ou falha inesperada → 500 sem detalhes internos.
 */
export const handleError: ErrorHandler = (err, c) => {
  const requestId = requestIdOf(c);
  const where = `${c.req.method} ${c.req.path} (req ${requestId})`;

  if (err instanceof AppError) {
    const logDetails = { context: err.context, cause: err.cause };
    if (err.status >= 500) {
      log.error(`${where} ${err.name}: ${err.message}`, logDetails);
    } else {
      log.warn(`${where} ${err.name}: ${err.message}`, err.context ?? "");
    }

    const body: ErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        ...(err instanceof ValidationError && { fields: err.fields }),
        ...(err.status >= 500 && { requestId }),
      },
    };
    return c.json(body, err.status);
  }

  log.error(`${where} erro inesperado`, err);
  const body: ErrorBody = {
    error: {
      code: "internal_error",
      message: "Internal server error",
      requestId,
    },
  };
  return c.json(body, 500);
};

export const handleNotFound: NotFoundHandler = (c) => {
  const body: ErrorBody = {
    error: {
      code: "route_not_found",
      message: `Route ${c.req.method} ${c.req.path} not found`,
    },
  };
  return c.json(body, 404);
};
