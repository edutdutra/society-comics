import type { z } from "zod";

/**
 * Códigos de erro da aplicação. É o contrato com o front: cada código
 * precisa de tradução em `Errors` no `src/i18n/messages/pt-BR.json`
 * (o typecheck falha se faltar). Novos códigos entram aqui.
 */
export const ERROR_CODES = [
  // genéricos
  "validation_failed",
  "route_not_found",
  "internal_error",
  "record_not_found",
  "record_conflict",
  // acesso
  "unauthenticated",
  "forbidden",
  "user_not_found",
  "access_request_not_found",
  "user_self_change",
  "last_admin",
  // Catalog
  "publication_not_found",
  "cover_not_found",
  // Wishlist
  "wish_cover_owned",
  // Followed Collection
  "publisher_collection_not_found",
  // infraestrutura
  "database_unavailable",
  // importação
  "import_url_unsupported",
  "import_page_not_found",
  "import_source_collection_not_found",
  "import_source_unavailable",
  "backfill_source_unsupported",
] as const;

/** Um dos `ERROR_CODES`. */
export type ErrorCode = (typeof ERROR_CODES)[number];

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 500 | 503;

type AppErrorOptions = {
  /** Erro original que causou este (aparece no log, nunca na resposta). */
  cause?: unknown;
  /** Dados extras para o log, ex.: `{ publicationId }`. Nunca vão na resposta. */
  context?: Record<string, unknown>;
};

/**
 * Base de todo erro esperado da aplicação. Regras de negócio lançam uma
 * subclasse com um `code`; o handler central da API transforma em resposta.
 * `message` é em inglês, para quem desenvolve; o usuário vê a tradução do `code`.
 */
export abstract class AppError extends Error {
  abstract readonly status: ErrorStatus;
  readonly context?: Record<string, unknown>;

  constructor(
    readonly code: ErrorCode,
    message: string,
    options: AppErrorOptions = {},
  ) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.context = options.context;
  }
}

/** Entrada inválida. `fields` mapeia o caminho do campo ao motivo. */
export class ValidationError extends AppError {
  readonly status = 400;

  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
    options?: AppErrorOptions,
  ) {
    super("validation_failed", message, options);
  }
}

/** O pedido não pode ser atendido como veio (ex.: URL de uma fonte desconhecida). */
export class BadRequestError extends AppError {
  readonly status = 400;
}

/** Pede estar logado: não há sessão, ou ela terminou. */
export class UnauthorizedError extends AppError {
  readonly status = 401;
}

/** Quem pede não pode fazer isso (ex.: uma escrita vinda de outro site). */
export class ForbiddenError extends AppError {
  readonly status = 403;
}

export class NotFoundError extends AppError {
  readonly status = 404;
}

/** O pedido conflita com o estado atual (ex.: item duplicado). */
export class ConflictError extends AppError {
  readonly status = 409;
}

/** Uma dependência externa (banco, Panini) está fora. */
export class ServiceUnavailableError extends AppError {
  readonly status = 503;
}

/**
 * Valida `input` com um schema Zod e lança `ValidationError` se falhar.
 * Use para dados que vêm de fora (requisições, importadores).
 */
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join(".") || "_root"] ??= issue.code;
  }
  throw new ValidationError("Input validation failed", fields, {
    cause: result.error,
  });
}

/** Formato de toda resposta de erro da API. */
export type ErrorBody = {
  error: {
    code: ErrorCode;
    message: string;
    fields?: Record<string, string>;
    requestId?: string;
  };
};
