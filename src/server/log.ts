/**
 * Logger mínimo com escopo: `[mongo] conectado em 120ms`.
 * Quando precisarmos de logs estruturados (produção), trocamos a
 * implementação aqui sem mexer em quem chama.
 */
export function createLogger(scope: string) {
  const prefix = `[${scope}]`;
  return {
    info: (message: string, ...details: unknown[]) =>
      console.info(prefix, message, ...details),
    warn: (message: string, ...details: unknown[]) =>
      console.warn(prefix, message, ...details),
    error: (message: string, ...details: unknown[]) =>
      console.error(prefix, message, ...details),
  };
}

export type Logger = ReturnType<typeof createLogger>;
