"use client";

import { ShoppingCartIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePurchaseMode } from "@/components/purchase-mode/use-purchase-mode";
import { Button } from "@/components/ui/button";

/**
 * A faixa abaixo do cabeçalho enquanto o Modo compra está ligado: lembra
 * que o que se marca entra a caminho e tem "Desligar". Desligado, nada.
 */
export function PurchaseModeBanner() {
  const t = useTranslations("PurchaseMode");
  const { on, set } = usePurchaseMode();
  if (!on) return null;
  return (
    <section
      aria-label={t("title")}
      className="border-y border-brand-soft-foreground/20 bg-brand-soft text-brand-soft-foreground"
    >
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <ShoppingCartIcon aria-hidden="true" className="size-4 shrink-0" />
        <p className="text-sm font-medium">{t("banner")}</p>
        <Button
          variant="outline"
          onClick={() => set(false)}
          className="ml-auto shrink-0 bg-card dark:bg-card"
        >
          {t("turnOff")}
        </Button>
      </div>
    </section>
  );
}
