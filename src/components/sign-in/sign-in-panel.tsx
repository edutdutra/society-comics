import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Session } from "@/lib/session";
import { type UrlParams, UrlUtils } from "@/lib/url-utils";
import { ReturnPathSchema } from "@/server/schemas/session/return-path";

type SignInPanelProps = {
  searchParams: Promise<UrlParams>;
};

/** O primeiro valor do parâmetro, ou `undefined`. */
function first(value: string | string[] | null | undefined) {
  return [value ?? []].flat()[0];
}

/**
 * O conteúdo de `/entrar`. O destino (`voltar`) só vale como caminho
 * interno; o link para o Google o leva junto. Com `acesso=pendente`,
 * avisa que o pedido foi registrado, com o e-mail; com `erro=falhou`,
 * avisa que não deu para entrar.
 */
export async function SignInPanel({ searchParams }: SignInPanelProps) {
  const params = await searchParams;
  const back = ReturnPathSchema.parse(first(params.voltar));
  if (await Session.currentUser()) redirect(back);

  const t = await getTranslations("SignIn");
  const email = first(params.email);
  const pending = first(params.acesso) === "pendente";
  const failed = first(params.erro) === "falhou";
  const googleHref = UrlUtils.href("/api/auth/google", { voltar: back });
  let action = t("google");
  if (failed) action = t("retry");

  return (
    <div className="flex max-w-md flex-col items-center gap-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {pending && (
        <output className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 text-sm">
          <p className="font-semibold">{t("pending.title")}</p>
          <p className="text-muted-foreground">{t("pending.description")}</p>
          {email && (
            <p className="text-muted-foreground">
              {t.rich("pending.email", {
                email,
                strong: (chunks) => (
                  <strong className="font-semibold text-foreground">
                    {chunks}
                  </strong>
                ),
              })}
            </p>
          )}
        </output>
      )}
      {failed && (
        <div
          role="alert"
          className="flex flex-col gap-1 rounded-xl border border-destructive/40 bg-card p-4 text-sm"
        >
          <p className="font-semibold">{t("failed.title")}</p>
          <p className="text-muted-foreground">{t("failed.description")}</p>
        </div>
      )}
      <p className="text-muted-foreground">{t("description")}</p>
      {/* um link comum: a rota da API leva ao Google, fora do app */}
      <a href={googleHref} className={buttonVariants()}>
        {action}
      </a>
    </div>
  );
}
