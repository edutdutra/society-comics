"use client";

import { cn } from "cn";
import { BookCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToggleOwned } from "@/components/catalog/use-toggle-owned";
import { Button } from "@/components/ui/button";

type OwnButtonProps = {
  publicationId: string;
  /** Se quem usa tem alguma capa da Publication. */
  owned: boolean;
  /** A capa do item, num cartão de "Minha coleção": tirar leva só ela. */
  coverSku?: string | null;
  className?: string;
};

/**
 * "Tenho", sobre a capa do cartão: um botão de alternância, preenchido
 * quando a Publication está na Collection. Marca a capa principal; tirar
 * leva a capa do cartão em "Minha coleção" e, em "Publicações", todas.
 */
export function OwnButton({
  publicationId,
  owned,
  coverSku = null,
  className,
}: OwnButtonProps) {
  const t = useTranslations("Collection");
  const toggle = useToggleOwned(publicationId, owned, coverSku);

  return (
    <Button
      size="icon"
      aria-label={t("own")}
      aria-pressed={toggle.owned}
      disabled={toggle.isPending}
      onClick={toggle.toggle}
      className={cn(
        "rounded-full border-border bg-card/90 text-foreground shadow-card backdrop-blur-sm hover:bg-card aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80 disabled:opacity-100",
        className,
      )}
    >
      <BookCheckIcon aria-hidden="true" className="size-5" />
    </Button>
  );
}
