"use client";

import { BookHeartIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ToggleButton } from "@/components/catalog/toggle-button";
import { useToggleWanted } from "@/components/catalog/use-toggle-wanted";

type WantButtonProps = {
  publicationId: string;
  /** Se quem usa quer a capa (ou, sem `coverSku`, alguma capa da Publication). */
  wanted: boolean;
  /**
   * A capa do botão: uma variante na página da Publication, ou a de um
   * cartão da Lista de desejos. Sem ela, querer vale para qualquer capa e
   * tirar leva todos os desejos da Publication.
   */
  coverSku?: string | null;
  /** Com o texto "Quero" ao lado do ícone, como ao lado do título da página. */
  labeled?: boolean;
  /** O nome acessível, quando "Quero" não basta (ex.: numa capa variante). */
  label?: string;
  className?: string;
};

/** "Quero": preenchido quando a capa (ou a Publication) está na Wishlist. */
export function WantButton({
  publicationId,
  wanted,
  coverSku = null,
  labeled = false,
  label,
  className,
}: WantButtonProps) {
  const t = useTranslations("Wishlist");
  const toggle = useToggleWanted(publicationId, wanted, coverSku);
  let text: string | undefined;
  if (labeled) text = t("want");
  return (
    <ToggleButton
      icon={BookHeartIcon}
      label={label ?? t("want")}
      text={text}
      hints={{ off: t("hint.off"), on: t("hint.on") }}
      pressed={toggle.value}
      pending={toggle.isPending}
      onToggle={toggle.toggle}
      className={className}
    />
  );
}
