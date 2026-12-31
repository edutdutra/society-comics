"use client";

import { PackageCheckIcon, TruckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ActionButton } from "@/components/catalog/action-button";
import { useSetOnOrder } from "@/components/catalog/use-set-on-order";

type OnOrderButtonProps = {
  publicationId: string;
  /** A capa que quem usa tem. */
  coverSku: string;
  /** Se ela está a caminho (On Order). */
  onOrder: boolean;
  /** Com o texto ao lado do ícone, como na página da Publication. */
  labeled?: boolean;
  /**
   * O número da capa variante, para o nome acessível dizer qual é; sem
   * ele, a capa principal.
   */
  variantNumber?: number;
  className?: string;
};

/**
 * A troca de estado de uma capa que se tem: "Chegou" quando ela está a
 * caminho, e "A caminho" quando já chegou (para corrigir uma marcação
 * errada). É uma ação, e não uma alternância: o botão diz o que o toque faz.
 */
export function OnOrderButton({
  publicationId,
  coverSku,
  onOrder,
  labeled = false,
  variantNumber,
  className,
}: OnOrderButtonProps) {
  const t = useTranslations("Collection.state");
  const state = useSetOnOrder(publicationId, coverSku, onOrder);
  let action: "arrive" | "order" = "order";
  let icon = TruckIcon;
  if (state.value) {
    action = "arrive";
    icon = PackageCheckIcon;
  }
  let label = t(`${action}.label`);
  if (variantNumber !== undefined) {
    label = t(`${action}.variant`, { number: variantNumber });
  }
  let text: string | undefined;
  if (labeled) text = t(`${action}.label`);
  return (
    <ActionButton
      icon={icon}
      label={label}
      text={text}
      hint={t(`${action}.hint`)}
      pending={state.isPending}
      onClick={state.toggle}
      className={className}
    />
  );
}
