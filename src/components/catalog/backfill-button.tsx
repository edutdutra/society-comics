"use client";

import { cn } from "cn";
import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  type BackfillResult,
  BackfillResultSchema,
} from "@/server/schemas/importer/backfill";

type BackfillButtonProps = {
  publicationId: string;
  /** Se há o que completar; sem nada, o botão não aparece. */
  backfillable: boolean;
};

/** O corpo de uma resposta de erro da API: só o código interessa, a mensagem é para quem desenvolve. */
const ErrorResponseSchema = z.object({ error: z.object({ code: z.string() }) });

/**
 * "Completar pela loja": pede o Backfill da Publication à API, mostra o
 * que foi completado (ou que a loja também não tem) e recarrega a página
 * com os dados novos. Fica sempre montado, mesmo sem o botão: quando o
 * Backfill completa tudo, a página recarregada não tem mais o que oferecer,
 * e a mensagem continua à vista.
 */
export function BackfillButton({
  publicationId,
  backfillable,
}: BackfillButtonProps) {
  const t = useTranslations("Publication.backfill");
  const tErrors = useTranslations("Errors");
  const format = useFormatter();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  /** A tradução do código de erro; um código sem tradução vira o erro genérico. */
  function errorMessage(body: unknown): string {
    const code = ErrorResponseSchema.safeParse(body).data?.error.code;
    if (code && tErrors.has(code as never)) return tErrors(code as never);
    return tErrors("internal_error");
  }

  /** O que foi completado, em lista, ou o aviso de que nada foi. */
  function summary(result: BackfillResult): string {
    const names = result.filled
      .filter((field) => t.has(`fields.${field}` as never))
      .map((field) => t(`fields.${field}` as never));
    if (result.variantCovers > 0) {
      names.push(t("fields.variantCovers", { count: result.variantCovers }));
    }
    if (names.length === 0) return t("nothing");
    return t("filled", {
      fields: format.list(names, { type: "conjunction" }),
    });
  }

  async function run() {
    setMessage(null);
    try {
      const response = await fetch(
        `/api/publications/${publicationId}/backfill`,
        { method: "POST" },
      );
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(errorMessage(body));
        return;
      }
      setMessage(summary(BackfillResultSchema.parse(body)));
      router.refresh();
    } catch {
      setMessage(tErrors("internal_error"));
    }
  }

  if (!backfillable && !message) return null;
  let label = t("action");
  if (isPending) label = t("running");

  return (
    <div className="flex flex-col items-end gap-2">
      {backfillable && (
        <Button
          variant="secondary"
          disabled={isPending}
          onClick={() => startTransition(run)}
        >
          <RefreshCwIcon
            aria-hidden="true"
            className={cn(isPending && "animate-spin")}
          />
          {label}
        </Button>
      )}
      <output className="max-w-xs text-right text-sm text-muted-foreground empty:hidden">
        {message}
      </output>
    </div>
  );
}
