import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";

/**
 * Marca ou tira a Publication da Collection de quem usa, pela API: marcar
 * vale para a capa principal, e tirar leva todas as capas. O estado muda na
 * hora (otimista) e fica até a página atualizada (`router.refresh`) trazer o
 * mesmo valor; se a API falhar, volta ao anterior e um toast mostra o erro.
 */
export function useToggleOwned(publicationId: string, owned: boolean) {
  const tErrors = useTranslations("Errors");
  const router = useRouter();
  const [optimistic, setOptimistic] = useState<boolean | null>(null);

  const mutation = useMutation<CollectionChange, ApiError, boolean>({
    mutationFn: (own) => {
      if (own) {
        return ApiClient.post("/collection", CollectionChangeSchema, {
          publicationId,
        });
      }
      return ApiClient.delete(
        `/collection/${publicationId}`,
        CollectionChangeSchema,
      );
    },
    onMutate: (own) => {
      setOptimistic(own);
    },
    onSuccess: () => {
      router.refresh();
    },
    onError: (error) => {
      setOptimistic(null);
      toast.error(tErrors(error.code));
    },
  });

  // o valor otimista só sai quando a escrita terminou e a página atualizada
  // já mostra o que foi pedido; antes disso, um `owned` antigo (de uma
  // atualização anterior ainda chegando) não pode trocá-lo
  if (optimistic !== null && !mutation.isPending && optimistic === owned) {
    setOptimistic(null);
  }

  const shown = optimistic ?? owned;
  return {
    owned: shown,
    isPending: mutation.isPending,
    toggle: () => mutation.mutate(!shown),
  };
}
