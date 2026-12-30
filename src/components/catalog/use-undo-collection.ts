import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";

/**
 * O "Desfazer" de uma escrita na Collection, pela API: manda a mudança que
 * a escrita devolveu e atualiza os dados da página. Os callbacks ficam na
 * mutation, e não no `mutate`, porque o botão que tirou o item pode já ter
 * saído da tela (o cartão de "Minha coleção" some) quando o toque chega.
 */
export function useUndoCollection() {
  const tErrors = useTranslations("Errors");
  const router = useRouter();

  return useMutation<CollectionChange, ApiError, CollectionChange>({
    mutationFn: (change) =>
      ApiClient.post("/collection/undo", CollectionChangeSchema, change),
    onSuccess: () => {
      router.refresh();
    },
    onError: (error) => {
      toast.error(tErrors(error.code));
    },
  });
}
