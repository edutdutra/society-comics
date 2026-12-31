"use client";

import { cn } from "cn";
import { ShoppingCartIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePurchaseMode } from "@/components/purchase-mode/use-purchase-mode";
import { Switch } from "@/components/ui/switch";

type PurchaseModeSwitchProps = {
  className?: string;
};

/**
 * A chave do Modo compra, na linha dos filtros das listas: um chip com o
 * carrinho, o nome e o interruptor. Ligada, fica em `brand-soft`. Espera a
 * leitura do modo: fica dentro de `<Suspense>`.
 */
export function PurchaseModeSwitch({ className }: PurchaseModeSwitchProps) {
  const t = useTranslations("PurchaseMode");
  const { on, set } = usePurchaseMode();
  return (
    <label
      className={cn(
        "inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-[13px] font-medium select-none has-data-checked:border-brand-soft-foreground/30 has-data-checked:bg-brand-soft has-data-checked:text-brand-soft-foreground sm:h-9",
        className,
      )}
    >
      <ShoppingCartIcon aria-hidden="true" className="size-4" />
      {t("title")}
      <Switch checked={on} onCheckedChange={set} />
    </label>
  );
}
