import { createContext, use } from "react";

/** O que o `PurchaseModeProvider` entrega. */
export type PurchaseModeContextValue = {
  /** O modo como o server o leu (o cookie), ainda por resolver. */
  mode: Promise<boolean>;
  /** O modo escolhido agora, até a página atualizada chegar; `null` sem escolha. */
  chosen: boolean | null;
  /** Liga ou desliga o modo neste aparelho. */
  set: (on: boolean) => void;
};

export const PurchaseModeContext =
  createContext<PurchaseModeContextValue | null>(null);

/**
 * O Modo compra: se está ligado e como mudar. Espera a leitura do server,
 * então quem usa fica dentro de `<Suspense>`.
 */
export function usePurchaseMode(): { on: boolean; set: (on: boolean) => void } {
  const context = use(PurchaseModeContext);
  if (!context) {
    throw new Error("usePurchaseMode needs a PurchaseModeProvider above it");
  }
  const on = context.chosen ?? use(context.mode);
  return { on, set: context.set };
}
