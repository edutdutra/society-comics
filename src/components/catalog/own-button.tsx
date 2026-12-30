"use client";

import { BookCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { CardToggleButton } from "@/components/catalog/card-toggle-button";
import { useToggleOwned } from "@/components/catalog/use-toggle-owned";

type OwnButtonProps = {
  publicationId: string;
  /** Se quem usa tem alguma capa da Publication. */
  owned: boolean;
  /** A capa do item, num cartão de "Minha coleção": tirar leva só ela. */
  coverSku?: string | null;
};

/**
 * "Tenho", sobre a capa do cartão, preenchido quando a Publication está na
 * Collection. Marca a capa principal; tirar leva a capa do cartão em
 * "Minha coleção" e, em "Publicações", todas.
 */
export function OwnButton({
  publicationId,
  owned,
  coverSku = null,
}: OwnButtonProps) {
  const t = useTranslations("Collection");
  const toggle = useToggleOwned(publicationId, owned, coverSku);
  return (
    <CardToggleButton
      icon={BookCheckIcon}
      label={t("own")}
      hints={{ off: t("hint.off"), on: t("hint.on") }}
      pressed={toggle.value}
      pending={toggle.isPending}
      onToggle={toggle.toggle}
    />
  );
}
