import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { useFollowSuggestion } from "@/components/follow-suggestion/use-follow-suggestion";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type OnOrderChange,
  OnOrderChangeSchema,
} from "@/server/schemas/collection/on-order-change";

/**
 * Troca, pela API, o estado de uma capa que quem usa tem: "Chegou" (de a
 * caminho para "Tenho") ou "A caminho". Otimista, como os botões de
 * alternância (`useOptimisticToggle`). Não pede confirmação: o toast traz
 * o "Desfazer", que repete a troca com o estado anterior. Quando nada
 * mudou (a capa saiu da coleção em outro aparelho, ou já estava no estado
 * pedido), não há toast: a página só se atualiza e mostra o estado atual.
 * Se a resposta sugere acompanhar a coleção, um segundo toast pergunta.
 */
export function useSetOnOrder(
  publicationId: string,
  coverSku: string,
  onOrder: boolean,
) {
  const t = useTranslations("Collection.state");
  const tActions = useTranslations("Actions");
  const showError = useApiErrorToast();
  const router = useRouter();
  const suggestFollow = useFollowSuggestion();
  const path = `/collection/${publicationId}/${encodeURIComponent(coverSku)}/state`;
  const write = (next: boolean) =>
    ApiClient.put(path, OnOrderChangeSchema, { onOrder: next });

  // na mutation, e não no `mutate`: o botão pode ter saído da tela (o
  // cartão de "Minha coleção" troca o "Chegou" pelo "Quero") quando o
  // toque no "Desfazer" chega
  const undo = useMutation<OnOrderChange, ApiError, boolean>({
    mutationFn: write,
    onSuccess: () => {
      router.refresh();
    },
    onError: showError,
  });

  return useOptimisticToggle({
    value: onOrder,
    mutationFn: write,
    onSuccess: ({ previous, suggestFollow: suggested }, next) => {
      if (previous === null || previous === next) return;
      let message = t("onOrder");
      if (!next) message = t("arrived");
      toast.success(message, {
        action: {
          label: tActions("undo"),
          onClick: () => undo.mutate(previous),
        },
      });
      if (suggested) suggestFollow(suggested);
    },
  });
}
