"use client";

import { BookCheckIcon, TruckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ToggleButton } from "@/components/catalog/toggle-button";
import { useToggleOwned } from "@/components/catalog/use-toggle-owned";
import { usePurchaseMode } from "@/components/purchase-mode/use-purchase-mode";

type OwnButtonProps = {
  publicationId: string;
  /** Se quem usa tem a capa (ou, sem `coverSku`, alguma capa da Publication). */
  owned: boolean;
  /** Se a capa (ou, sem `coverSku`, todas as que tem) está a caminho. */
  onOrder?: boolean;
  /**
   * Se a Publication está em pré-venda: marcar a põe a caminho, e o botão
   * já mostra o caminhão enquanto a página se atualiza.
   */
  preSale?: boolean;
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

/**
 * "Tenho": preenchido quando a capa (ou a Publication) está na Collection;
 * a caminho (On Order), com o caminhão no lugar do livro. No Modo compra,
 * desligado ele já mostra o caminhão (e, com texto, "A caminho"), e
 * marcar põe a capa a caminho; ligado, continua tirando da coleção.
 * Espera a leitura do modo: fica dentro de `<Suspense>`.
 */
export function OwnButton({
  publicationId,
  owned,
  onOrder = false,
  preSale = false,
  coverSku = null,
  labeled = false,
  label,
  className,
}: OwnButtonProps) {
  const t = useTranslations("Collection");
  const purchaseMode = usePurchaseMode().on;
  const toggle = useToggleOwned(publicationId, owned, coverSku, purchaseMode);
  // o que um toque no botão desligado faz: no modo, comprar a caminho
  let name = t("own");
  let hintOff = t("hint.off");
  if (purchaseMode) hintOff = t("hint.purchase");
  let icon = BookCheckIcon;
  if (!toggle.value && purchaseMode) {
    name = t("onOrderLabel");
    icon = TruckIcon;
  }
  // ligado agora: a caminho se já estava, ou se acabou de marcar no modo
  // ou numa pré-venda
  const marksOnOrder = purchaseMode || preSale;
  if (toggle.value && (onOrder || (!owned && marksOnOrder))) icon = TruckIcon;
  // o nome muda com o texto só no botão com texto; o redondo continua "Tenho"
  let text: string | undefined;
  let accessibleName = label ?? t("own");
  if (labeled) {
    text = name;
    accessibleName = label ?? name;
  }
  return (
    <ToggleButton
      icon={icon}
      label={accessibleName}
      text={text}
      hints={{ off: hintOff, on: t("hint.on") }}
      pressed={toggle.value}
      pending={toggle.isPending}
      onToggle={toggle.toggle}
      className={className}
    />
  );
}
