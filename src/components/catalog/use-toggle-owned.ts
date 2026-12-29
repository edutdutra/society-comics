import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";

/**
 * Marca ou tira a Publication da Collection de quem usa, pela API: marcar
 * vale para a capa principal; tirar leva a capa dada (`coverSku`, o item de
 * um cartão de "Minha coleção") ou, sem ela, todas as capas.
 *
 * O estado muda na hora (otimista): enquanto a escrita corre e a página
 * atualizada (`router.refresh`, numa transição) não chega, mostra o valor
 * pedido, que é o `variables` da mutation. Se a API falhar, volta ao
 * anterior e um toast mostra o erro.
 */
export function useToggleOwned(
  publicationId: string,
  owned: boolean,
  coverSku: string | null = null,
) {
  const tErrors = useTranslations("Errors");
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();

  const mutation = useMutation<CollectionChange, ApiError, boolean>({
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
    onSuccess: () => {
      startTransition(() => router.refresh());
    },
    onError: (error) => {
      toast.error(tErrors(error.code));
    },
  });

  const isPending = mutation.isPending || isRefreshing;
  let shown = owned;
  if (isPending && mutation.variables !== undefined) shown = mutation.variables;

  return {
    owned: shown,
    isPending,
    toggle: () => mutation.mutate(!shown),
  };
}
