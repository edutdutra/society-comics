import { useTranslations } from "next-intl";
import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { useUndoToast } from "@/components/catalog/use-undo-toast";
import { useFollowSuggestion } from "@/components/follow-suggestion/use-follow-suggestion";
import { ApiClient } from "@/lib/api-client";
import { CollectionChangeSchema } from "@/server/schemas/collection/collection-change";

/**
 * Marca ou tira da Collection de quem usa, pela API, a capa dada
 * (`coverSku`: o item de um cartão de "Minha coleção", ou a principal ou
 * uma variante na página da Publication). Sem ela, marcar vale para a capa
 * principal e tirar leva todas as capas da Publication. Otimista, como
 * todo botão de alternância (`useOptimisticToggle`). Tirar não pede
 * confirmação: o toast "Removida da sua coleção" traz o "Desfazer". Marcar
 * uma capa que atende um desejo é o "comprei": o toast "Movida para sua
 * coleção" traz o "Desfazer", que tira o item e devolve o desejo. Com
 * `onOrder` (o Modo compra), marcar põe a capa a caminho. Se a resposta
 * sugere acompanhar a coleção, um segundo toast pergunta.
 */
export function useToggleOwned(
  publicationId: string,
  owned: boolean,
  coverSku: string | null = null,
  onOrder = false,
) {
  const t = useTranslations("Collection");
  const offerUndo = useUndoToast("/collection/undo", CollectionChangeSchema);
  const suggestFollow = useFollowSuggestion();

  return useOptimisticToggle({
    value: owned,
    mutationFn: (own) => {
      if (own) {
        return ApiClient.post("/collection", CollectionChangeSchema, {
          publicationId,
          coverSku,
          onOrder,
        });
      }
      let path = `/collection/${publicationId}`;
      if (coverSku !== null) path += `/${encodeURIComponent(coverSku)}`;
      return ApiClient.delete(path, CollectionChangeSchema);
    },
    // marcar sem atender desejo nenhum não mostra toast: o botão
    // preenchido já diz que deu certo
    onSuccess: (change, own) => {
      if (!own && change.removed.length > 0) offerUndo(t("removed"), change);
      if (own && change.removedWishes.length > 0) {
        let message = t("moved");
        if (onOrder) message = t("movedOnOrder");
        offerUndo(message, change);
      }
      if (own && change.suggestFollow) suggestFollow(change.suggestFollow);
    },
  });
}
