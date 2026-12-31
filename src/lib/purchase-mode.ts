import { cookies } from "next/headers";
import { cache } from "react";
import { PURCHASE_MODE_COOKIE } from "@/config/purchase-mode";
import { Session } from "@/lib/session";

/**
 * O Modo compra de quem está usando, para as páginas. Lê o cookie uma vez
 * por requisição (`cache` do React). Só vale para o User: o Visitor nunca
 * está no modo, mesmo com o cookie de uma sessão que terminou.
 */
export class PurchaseMode {
  /** Se o modo está ligado. Quem espera a resposta fica dentro de `<Suspense>`. */
  static readonly isOn = cache(async (): Promise<boolean> => {
    const cookie = (await cookies()).get(PURCHASE_MODE_COOKIE.name)?.value;
    if (cookie !== PURCHASE_MODE_COOKIE.on) return false;
    return (await Session.currentUser()) !== null;
  });
}
