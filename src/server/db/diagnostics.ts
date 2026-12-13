/** Host do cluster, sem usuário e senha, para aparecer em log. */
export function describeMongoTarget(uri: string): string {
  const match = uri.match(/^[^:]+:\/\/(?:[^@/]*@)?([^/?]+)/);
  return match?.[1] ?? "(MONGODB_URI em formato inesperado)";
}

/** Mensagem de erro sem credenciais, mais uma dica da causa provável. */
export function explainMongoError(error: unknown): {
  message: string;
  hint?: string;
} {
  const raw = error instanceof Error ? error.message : String(error);
  const message = raw.replace(/(:\/\/)[^@/\s]*@/g, "$1****@");

  if (/SSL alert number 80|tlsv1 alert internal error/i.test(raw)) {
    return {
      message,
      hint: "Provável causa: seu IP não está liberado no Network Access do Atlas.",
    };
  }
  if (/bad auth|authentication failed/i.test(raw)) {
    return {
      message,
      hint: "Provável causa: usuário ou senha incorretos na MONGODB_URI.",
    };
  }
  if (/ENOTFOUND|querySrv/i.test(raw)) {
    return {
      message,
      hint: "Provável causa: host do cluster errado na MONGODB_URI ou sem internet.",
    };
  }
  return { message };
}
