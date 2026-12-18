"use client";

import { useTranslations } from "next-intl";
import { PageMain } from "@/components/page-main";
import { Button } from "@/components/ui/button";

// Erros inesperados ao renderizar uma página. Em produção o Next não
// repassa a mensagem original, só um `digest` que aparece no log do servidor.
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const t = useTranslations("ErrorPage");
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <PageMain className="items-center justify-center gap-3 text-center">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("description")}</p>
      {digest && (
        <p className="text-sm text-muted-foreground">
          {t("reference", { digest })}
        </p>
      )}
      <Button onClick={() => retry()} className="mt-2">
        {t("retry")}
      </Button>
    </PageMain>
  );
}
