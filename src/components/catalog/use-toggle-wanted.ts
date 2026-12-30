import { useTranslations } from "next-intl";
import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { useUndoToast } from "@/components/catalog/use-undo-toast";
import { ApiClient } from "@/lib/api-client";
import { WishlistChangeSchema } from "@/server/schemas/wishlist/wishlist-change";

/**
 * Põe ou tira a Publication da Wishlist de quem usa, pela API: querer vale
 * para qualquer capa, e tirar leva todos os desejos dela. Querer o que já
 * se tem volta com `wish_cover_owned`, que o toast traduz. Otimista, como
 * todo botão de alternância (`useOptimisticToggle`). Tirar não pede
 * confirmação: o toast "Removida da lista de desejos" traz o "Desfazer".
 */
export function useToggleWanted(publicationId: string, wanted: boolean) {
  const t = useTranslations("Wishlist");
  const offerUndo = useUndoToast("/wishlist/undo", WishlistChangeSchema);

  return useOptimisticToggle({
    value: wanted,
    mutationFn: (want) => {
      if (want) {
        return ApiClient.post("/wishlist", WishlistChangeSchema, {
          publicationId,
        });
      }
      return ApiClient.delete(
        `/wishlist/${publicationId}`,
        WishlistChangeSchema,
      );
    },
    // só tirar oferece o "Desfazer": marcar também pode tirar itens (o
    // "qualquer capa" troca as capas específicas), mas não é uma remoção
    onSuccess: (change, want) => {
      if (!want && change.removed.length > 0) offerUndo(t("removed"), change);
    },
  });
}
