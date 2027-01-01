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
 * Aprova um pedido de acesso, pela API: a pessoa passa para "Quem tem
 * acesso" e entra como User na próxima vez. Avisa num toast e atualiza a
 * página.
 */
export function useApprove(id: string, person: string) {
  const t = useTranslations("People.requests");
  const showError = useApiErrorToast();
  const router = useRouter();

  return useMutation<AccessRequestResult, ApiError>({
    mutationFn: () =>
      ApiClient.post(
        `/access-requests/${id}/approve`,
        AccessRequestResultSchema,
      ),
    onSuccess: () => {
      toast.success(t("approved", { person }));
      router.refresh();
    },
    onError: showError,
  });
}
