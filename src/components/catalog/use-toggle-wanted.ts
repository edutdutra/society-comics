import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { ApiClient } from "@/lib/api-client";
import { WishlistChangeSchema } from "@/server/schemas/wishlist/wishlist-change";

/**
 * Põe ou tira a Publication da Wishlist de quem usa, pela API: querer vale
 * para qualquer capa, e tirar leva todos os desejos dela. Querer o que já
 * se tem volta com `wish_cover_owned`, que o toast traduz. Otimista, como
 * todo botão de alternância (`useOptimisticToggle`).
 */
export function useToggleWanted(publicationId: string, wanted: boolean) {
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
  });
}
