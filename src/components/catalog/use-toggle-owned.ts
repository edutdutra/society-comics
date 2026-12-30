import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useOptimisticToggle } from "@/components/catalog/use-optimistic-toggle";
import { useUndoCollection } from "@/components/catalog/use-undo-collection";
import { ApiClient } from "@/lib/api-client";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";

/**
 * Marca ou tira a Publication da Collection de quem usa, pela API: marcar
 * vale para a capa principal; tirar leva a capa dada (`coverSku`, o item de
 * um cartão de "Minha coleção") ou, sem ela, todas as capas. Otimista, como
 * todo botão de alternância (`useOptimisticToggle`). Tirar não pede
 * confirmação: o toast "Removida da sua coleção" traz o "Desfazer".
 */
export function useToggleOwned(
  publicationId: string,
  owned: boolean,
  coverSku: string | null = null,
) {
  const t = useTranslations("Collection");
  const undo = useUndoCollection();

  const offerUndo = (change: CollectionChange) => {
    if (change.removed.length === 0) return;
    toast.success(t("removed"), {
      action: { label: t("undo"), onClick: () => undo.mutate(change) },
    });
  };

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
    onSuccess: offerUndo,
  });
}
