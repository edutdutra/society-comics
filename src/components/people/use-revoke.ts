import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type RevokeResult,
  RevokeResultSchema,
} from "@/server/schemas/user/revoke";

/**
 * Remove o acesso de alguém, pela API. A pessoa sai na hora; avisa num
 * toast e atualiza a lista de "Pessoas".
 */
export function useRevoke(id: string, person: string) {
  const t = useTranslations("People.list");
  const showError = useApiErrorToast();
  const router = useRouter();

  return useMutation<RevokeResult, ApiError>({
    mutationFn: () => ApiClient.delete(`/users/${id}`, RevokeResultSchema),
    onSuccess: () => {
      toast.success(t("revoked", { person }));
      router.refresh();
    },
    onError: showError,
  });
}
