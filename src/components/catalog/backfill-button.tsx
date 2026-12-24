"use client";

import { cn } from "cn";
import { RefreshCwIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useBackfill } from "@/components/catalog/use-backfill";
import { Button } from "@/components/ui/button";

type BackfillButtonProps = {
  publicationId: string;
};

/** "Completar pela loja": dispara o Backfill da Publication; o ícone gira enquanto roda. */
export function BackfillButton({ publicationId }: BackfillButtonProps) {
  const t = useTranslations("Publication.backfill");
  const backfill = useBackfill(publicationId);
  let label = t("action");
  if (backfill.isPending) label = t("running");

  return (
    <Button
      variant="secondary"
      disabled={backfill.isPending}
      onClick={() => backfill.mutate()}
    >
      <RefreshCwIcon
        aria-hidden="true"
        className={cn(backfill.isPending && "animate-spin")}
      />
      {label}
    </Button>
  );
}
