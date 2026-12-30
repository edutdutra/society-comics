import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type BackfillResult,
  BackfillResultSchema,
} from "@/server/schemas/importer/backfill";

/**
 * O Backfill da Publication (ver GLOSSARY.md), pela API. No fim avisa num
 * toast o que foi completado (ou que a loja também não tem, ou o erro) e
 * atualiza os dados da página: o `router.refresh` roda de novo os Server
 * Components, sem recarregar a página nem perder o estado do cliente.
 */
export function useBackfill(publicationId: string) {
  const t = useTranslations("Publication.backfill");
  const showError = useApiErrorToast();
  const format = useFormatter();
  const router = useRouter();

  return useMutation<BackfillResult, ApiError>({
    mutationFn: () =>
      ApiClient.post(
        `/publications/${publicationId}/backfill`,
        BackfillResultSchema,
      ),
    onSuccess: (result) => {
      const names = result.filled.map((field) => t(`fields.${field}`));
      if (result.variantCovers > 0) {
        names.push(t("fields.variantCovers", { count: result.variantCovers }));
      }
      if (names.length === 0) {
        toast.warning(t("nothing"));
      } else {
        const fields = format.list(names, { type: "conjunction" });
        toast.success(t("filled", { fields }));
      }
      router.refresh();
    },
    onError: showError,
  });
}
