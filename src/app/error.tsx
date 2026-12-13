"use client";

import { useTranslations } from "next-intl";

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
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="opacity-70">{t("description")}</p>
      {digest && (
        <p className="text-sm opacity-50">{t("reference", { digest })}</p>
      )}
      <button
        type="button"
        onClick={() => retry()}
        className="mt-2 rounded-md border px-4 py-2 hover:bg-foreground/5"
      >
        {t("retry")}
      </button>
    </main>
  );
}
