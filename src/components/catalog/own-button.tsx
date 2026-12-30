"use client";

import { BookCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ToggleButton } from "@/components/catalog/toggle-button";
import { useToggleOwned } from "@/components/catalog/use-toggle-owned";

type OwnButtonProps = {
  publicationId: string;
  /** Se quem usa tem a capa (ou, sem `coverSku`, alguma capa da Publication). */
  owned: boolean;
  /**
   * A capa do botão: a do item num cartão de "Minha coleção", a principal
   * ou uma variante na página da Publication. Sem ela, marcar vale para a
   * principal e tirar leva todas as capas.
   */
  coverSku?: string | null;
  /** Com o texto "Tenho" ao lado do ícone, como na página da Publication. */
  labeled?: boolean;
  /** O nome acessível, quando "Tenho" não basta (ex.: numa capa variante). */
  label?: string;
  className?: string;
};

/** "Tenho": preenchido quando a capa (ou a Publication) está na Collection. */
export function OwnButton({
  publicationId,
  owned,
  coverSku = null,
  labeled = false,
  label,
  className,
}: OwnButtonProps) {
  const t = useTranslations("Collection");
  const toggle = useToggleOwned(publicationId, owned, coverSku);
  let text: string | undefined;
  if (labeled) text = t("own");
  return (
    <ToggleButton
      icon={BookCheckIcon}
      label={label ?? t("own")}
      text={text}
      hints={{ off: t("hint.off"), on: t("hint.on") }}
      pressed={toggle.value}
      pending={toggle.isPending}
      onToggle={toggle.toggle}
      className={className}
    />
  );
}
