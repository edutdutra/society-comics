import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { useApiErrorToast } from "@/components/use-api-error-toast";
import { ApiClient, type ApiError } from "@/lib/api-client";
import {
  type FollowResult,
  FollowResultSchema,
  type FollowScope,
} from "@/server/schemas/follow/follow-collection";

/**
 * Acompanha a Publisher Collection pela API, com os números escolhidos
 * (`scope`). O toast diz quantos entraram na Lista de desejos, e a página
 * se atualiza numa transição: `isPending` vale até a página nova chegar.
 */
export function useFollowCollection(code: string, name: string) {
  const t = useTranslations("Follow");
  const showError = useApiErrorToast();
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();

  const mutation = useMutation<FollowResult, ApiError, FollowScope>({
    mutationFn: (scope) =>
      ApiClient.post("/followed-collections", FollowResultSchema, {
        code,
        scope,
      }),
    onSuccess: ({ wishesAdded }) => {
      toast.success(t("followed", { collection: name, count: wishesAdded }));
      startTransition(() => router.refresh());
    },
    onError: showError,
  });

  return {
    follow: mutation.mutate,
    isPending: mutation.isPending || isRefreshing,
  };
}
