import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type UnfollowResult,
  UnfollowResultSchema,
} from "@/server/schemas/follow/follow-collection";

/**
 * Deixa de acompanhar a Publisher Collection pela API. Os desejos ficam,
 * e o toast lembra disso; a página se atualiza numa transição, e
 * `isPending` vale até ela chegar.
 */
export function useUnfollowCollection(code: string, name: string) {
  const t = useTranslations("Follow");
  const showError = useApiErrorToast();
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();

  const mutation = useMutation<UnfollowResult, ApiError>({
    mutationFn: () =>
      ApiClient.delete(
        `/followed-collections/${encodeURIComponent(code)}`,
        UnfollowResultSchema,
      ),
    onSuccess: () => {
      toast.success(t("unfollowed", { collection: name }));
      startTransition(() => router.refresh());
    },
    onError: showError,
  });

  return {
    unfollow: () => mutation.mutate(),
    isPending: mutation.isPending || isRefreshing,
  };
}
