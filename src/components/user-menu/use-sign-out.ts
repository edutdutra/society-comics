import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type SignOutResult,
  SignOutResultSchema,
} from "@/server/schemas/session/sign-out";

/**
 * "Sair", pela API: encerra a sessão deste aparelho e leva a
 * "Publicações", que o `router.refresh` mostra de novo como Visitor.
 */
export function useSignOut() {
  const t = useTranslations("UserMenu");
  const showError = useApiErrorToast();
  const router = useRouter();

  return useMutation<SignOutResult, ApiError>({
    mutationFn: () => ApiClient.post("/auth/sair", SignOutResultSchema),
    onSuccess: () => {
      toast.success(t("signedOut"));
      router.push("/");
      router.refresh();
    },
    onError: showError,
  });
}
