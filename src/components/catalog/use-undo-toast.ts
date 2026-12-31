import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { z } from "zod";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";

/**
 * O toast de uma escrita que se desfaz (tirar da Collection ou da
 * Wishlist), com o botão "Desfazer". O toque manda a mudança que a escrita
 * devolveu para o desfazer da lista (`path`) e atualiza os dados da página.
 * Os callbacks ficam na mutation, e não no `mutate`, porque o botão que
 * tirou o item pode já ter saído da tela (o cartão de uma lista pessoal
 * some) quando o toque chega.
 */
export function useUndoToast<TChange>(
  path: string,
  schema: z.ZodType<TChange>,
) {
  const t = useTranslations("Actions");
  const showError = useApiErrorToast();
  const router = useRouter();

  const undo = useMutation<TChange, ApiError, TChange>({
    mutationFn: (change) => ApiClient.post(path, schema, change),
    onSuccess: () => {
      router.refresh();
    },
    onError: showError,
  });

  return (message: string, change: TChange) => {
    toast.success(message, {
      action: { label: t("undo"), onClick: () => undo.mutate(change) },
    });
  };
}
