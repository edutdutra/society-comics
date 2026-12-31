import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type InviteResult,
  InviteResultSchema,
} from "@/server/schemas/user/invite";

/**
 * Convida um e-mail, pela API. Avisa num toast e atualiza a lista de
 * "Pessoas", que o `router.refresh` lê de novo.
 */
export function useInvite() {
  const t = useTranslations("People.invite");
  const showError = useApiErrorToast();
  const router = useRouter();

  return useMutation<InviteResult, ApiError, string>({
    mutationFn: (email) =>
      ApiClient.post("/users", InviteResultSchema, { email }),
    onSuccess: (_result, email) => {
      toast.success(t("done", { email: email.trim().toLowerCase() }));
      router.refresh();
    },
    onError: showError,
  });
}
