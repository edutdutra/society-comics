/**
 * `pnpm users:admin <email>`: torna o e-mail Admin (spec 0004, "Comando do
 * primeiro Admin"). Na primeira vez, o e-mail fica com o dono provisório,
 * com a Collection e a Wishlist dele; depois, serve de socorro se o app
 * ficar sem Admin que consiga entrar. É apresentação: os textos ficam aqui
 * mesmo, e só os erros vêm traduzidos do `pt-BR.json`, pelo `code`.
 */
import { createTranslator } from "next-intl";
import messages from "@/i18n/messages/pt-BR.json";
import { AppError, ValidationError } from "@/server/errors";
import type {
  GrantAdminOutcome,
  GrantAdminResult,
} from "@/server/schemas/user/grant-admin";
import { closeServices, getServices } from "@/server/services";

const tError = createTranslator({
  locale: "pt-BR",
  messages,
  namespace: "Errors",
});

/** O que o comando fez, por resultado do `grantAdmin`. */
const DONE: Record<GrantAdminOutcome, (email: string) => string> = {
  adopted: (email) =>
    `${email} agora é Admin e ficou com a coleção e a lista de desejos que já estavam no app.`,
  created: (email) => `${email} agora é Admin.`,
  restored: (email) => `${email} tinha sido removido e voltou como Admin.`,
  granted: (email) => `${email} agora é Admin.`,
};

async function main(argv: string[]): Promise<number> {
  const [email, ...rest] = argv;
  if (!email || rest.length > 0) {
    console.error("Uso: pnpm users:admin <email>");
    return 1;
  }
  const { users } = await getServices();
  printResult(await users.grantAdmin({ email }));
  return 0;
}

function printResult(result: GrantAdminResult) {
  console.info(DONE[result.outcome](result.email));
  if (result.status === "invited") {
    console.info(
      "  Ainda não entrou: o acesso vale na primeira entrada com a conta Google desse e-mail.",
    );
  }
}

function printError(error: unknown) {
  if (error instanceof ValidationError && error.fields?.email) {
    console.error("Erro: e-mail inválido.");
    return;
  }
  if (error instanceof AppError) {
    console.error(`Erro: ${tError(error.code)}`);
    return;
  }
  console.error(error);
  console.error(`Erro: ${tError("internal_error")}`);
}

main(process.argv.slice(2))
  .catch((error: unknown) => {
    printError(error);
    return 1;
  })
  .then(async (code) => {
    // sem process.exit: ele cortaria a saída ainda no buffer
    process.exitCode = code;
    await closeServices();
  });
