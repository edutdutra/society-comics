import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import type { ApiError } from "@/lib/api-client";

type OptimisticToggleOptions<TData> = {
  /** O valor que a página mostra agora. */
  value: boolean;
  /** A escrita na API que leva ao valor pedido. */
  mutationFn: (next: boolean) => Promise<TData>;
  /**
   * O que fazer com a resposta da escrita, além de atualizar a página (ex.:
   * o toast com "Desfazer"); `next` é o valor pedido.
   */
  onSuccess?: (data: TData, next: boolean) => void;
};

/**
 * Um botão de alternância que escreve na API, como "Tenho" e "Quero". O
 * estado muda na hora (otimista): enquanto a escrita corre e a página
 * atualizada (`router.refresh`, numa transição) não chega, mostra o valor
 * pedido, que é o `variables` da mutation. Se a API falhar, volta ao
 * anterior e um toast mostra a tradução do erro.
 */
export function useOptimisticToggle<TData>({
  value,
  mutationFn,
  onSuccess,
}: OptimisticToggleOptions<TData>) {
  const showError = useApiErrorToast();
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();

  const mutation = useMutation<TData, ApiError, boolean>({
    mutationFn,
    onSuccess: (data, next) => {
      onSuccess?.(data, next);
      startTransition(() => router.refresh());
    },
    onError: showError,
  });

  const isPending = mutation.isPending || isRefreshing;
  let shown = value;
  if (isPending && mutation.variables !== undefined) shown = mutation.variables;

  return {
    value: shown,
    isPending,
    toggle: () => mutation.mutate(!shown),
  };
}
