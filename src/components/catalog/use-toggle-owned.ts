import { useTranslations } from "next-intl";
import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { useUndoToast } from "@/components/catalog/use-undo-toast";
import { ApiClient } from "@/lib/api-client";
import { CollectionChangeSchema } from "@/server/schemas/collection/collection-change";

/**
 * Marca ou tira da Collection de quem usa, pela API, a capa dada
 * (`coverSku`: o item de um cartão de "Minha coleção", ou a principal ou
 * uma variante na página da Publication). Sem ela, marcar vale para a capa
 * principal e tirar leva todas as capas da Publication. Otimista, como
 * todo botão de alternância (`useOptimisticToggle`). Tirar não pede
 * confirmação: o toast "Removida da sua coleção" traz o "Desfazer".
 */
export function useToggleOwned(
  publicationId: string,
  owned: boolean,
  coverSku: string | null = null,
) {
  const t = useTranslations("Collection");
  const offerUndo = useUndoToast("/collection/undo", CollectionChangeSchema);

  return useOptimisticToggle({
    value: owned,
    mutationFn: (own) => {
      if (own) {
        const body: { publicationId: string; coverSku?: string } = {
          publicationId,
        };
        if (coverSku !== null) body.coverSku = coverSku;
        return ApiClient.post("/collection", CollectionChangeSchema, body);
      }
      let path = `/collection/${publicationId}`;
      if (coverSku !== null) path += `/${encodeURIComponent(coverSku)}`;
      return ApiClient.delete(path, CollectionChangeSchema);
    },
    // só tirar oferece o "Desfazer": marcar também pode tirar itens (o
    // "qualquer capa" troca as capas específicas), mas não é uma remoção
    onSuccess: (change, own) => {
      if (!own && change.removed.length > 0) offerUndo(t("removed"), change);
    },
  });
}
