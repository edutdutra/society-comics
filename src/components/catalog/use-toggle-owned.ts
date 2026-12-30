import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { ApiClient } from "@/lib/api-client";
import { CollectionChangeSchema } from "@/server/schemas/collection/collection-change";

/**
 * Marca ou tira a Publication da Collection de quem usa, pela API: marcar
 * vale para a capa principal; tirar leva a capa dada (`coverSku`, o item de
 * um cartão de "Minha coleção") ou, sem ela, todas as capas. Otimista, como
 * todo botão de alternância (`useOptimisticToggle`).
 */
export function useToggleOwned(
  publicationId: string,
  owned: boolean,
  coverSku: string | null = null,
) {
  return useOptimisticToggle({
    value: owned,
    mutationFn: (own) => {
      if (own) {
        return ApiClient.post("/collection", CollectionChangeSchema, {
          publicationId,
        });
      }
      let path = `/collection/${publicationId}`;
      if (coverSku !== null) path += `/${encodeURIComponent(coverSku)}`;
      return ApiClient.delete(path, CollectionChangeSchema);
    },
  });
}
