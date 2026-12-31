"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "sonner";
import type { ApiError } from "@/lib/api-client";

/**
 * Mostra num toast a tradução do erro de uma ação na API. Se a sessão
 * terminou (`unauthenticated`), atualiza a página, que passa a mostrar a
 * tela de Visitor (spec 0004, história 35).
 */
export function useApiErrorToast(): (error: ApiError) => void {
  const tErrors = useTranslations("Errors");
  const router = useRouter();
  return useCallback(
    (error: ApiError) => {
      toast.error(tErrors(error.code));
      if (error.code === "unauthenticated") router.refresh();
    },
    [tErrors, router],
  );
}
