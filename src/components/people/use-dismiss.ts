import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type AccessRequestResult,
  AccessRequestResultSchema,
} from "@/server/schemas/user/access-request";

/**
 * Dispensa um pedido de acesso, pela API: ele sai da lista, e volta se a
 * pessoa tentar entrar de novo. Avisa num toast e atualiza a página.
 */
export function useDismiss(id: string, person: string) {
  const t = useTranslations("People.requests");
  const showError = useApiErrorToast();
  const router = useRouter();

  return useMutation<AccessRequestResult, ApiError>({
    mutationFn: () =>
      ApiClient.delete(`/access-requests/${id}`, AccessRequestResultSchema),
    onSuccess: () => {
      toast.success(t("dismissed", { person }));
      router.refresh();
    },
    onError: showError,
  });
}
