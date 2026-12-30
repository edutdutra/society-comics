"use client";

import { BookHeartIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { CardToggleButton } from "@/components/catalog/card-toggle-button";
import { useToggleWanted } from "@/components/catalog/use-toggle-wanted";

type WantButtonProps = {
  publicationId: string;
  /** Se quem usa quer alguma capa da Publication (ou qualquer uma). */
  wanted: boolean;
};

/**
 * "Quero", sobre a capa do cartão, ao lado do "Tenho", preenchido quando a
 * Publication está na Wishlist. Querer vale para qualquer capa; tirar leva
 * todos os desejos dela.
 */
export function WantButton({ publicationId, wanted }: WantButtonProps) {
  const t = useTranslations("Wishlist");
  const toggle = useToggleWanted(publicationId, wanted);
  return (
    <CardToggleButton
      icon={BookHeartIcon}
      label={t("want")}
      hints={{ off: t("hint.off"), on: t("hint.on") }}
      pressed={toggle.value}
      pending={toggle.isPending}
      onToggle={toggle.toggle}
    />
  );
}
