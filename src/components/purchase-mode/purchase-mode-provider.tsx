"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PurchaseModeContext } from "@/components/purchase-mode/use-purchase-mode";
import { PURCHASE_MODE_COOKIE } from "@/config/purchase-mode";

type PurchaseModeProviderProps = {
  /** A leitura do server (`PurchaseMode.isOn()`), sem esperar por ela. */
  mode: Promise<boolean>;
  children: ReactNode;
};

/**
 * Entrega o Modo compra aos componentes do cliente (ver `usePurchaseMode`).
 * O layout cria a leitura do cookie e a passa sem esperar: só quem a usa
 * espera, dentro do próprio `<Suspense>` (guia "Authentication with Cache
 * Components" do Next). Mudar o modo grava o cookie, mostra o modo novo na
 * hora e atualiza a página, que volta com a leitura nova; a escolha vale
 * só para a leitura em que foi feita. Com dois toques seguidos, só a
 * última gravação atualiza a página: uma atualização no meio traria o
 * cookie de antes. Se o cookie não grava, a escolha volta atrás e um toast
 * avisa.
 */
export function PurchaseModeProvider({
  mode,
  children,
}: PurchaseModeProviderProps) {
  const router = useRouter();
  const tErrors = useTranslations("Errors");
  // a última escolha: uma gravação mais antiga não atualiza a página
  const latest = useRef(0);
  const [chosen, setChosen] = useState<{
    mode: Promise<boolean>;
    on: boolean;
  } | null>(null);

  const set = useCallback(
    (on: boolean) => {
      const write = ++latest.current;
      setChosen({ mode, on });
      writeCookie(on).then(
        () => {
          if (write === latest.current) router.refresh();
        },
        () => {
          if (write !== latest.current) return;
          setChosen(null);
          toast.error(tErrors("internal_error"));
        },
      );
    },
    [mode, router, tErrors],
  );

  const value = useMemo(() => {
    let current: boolean | null = null;
    if (chosen?.mode === mode) current = chosen.on;
    return { mode, chosen: current, set };
  }, [mode, chosen, set]);

  return <PurchaseModeContext value={value}>{children}</PurchaseModeContext>;
}

/** Grava (ligado) ou apaga (desligado) o cookie do modo neste aparelho. */
async function writeCookie(on: boolean) {
  const { name } = PURCHASE_MODE_COOKIE;
  if (typeof cookieStore === "undefined") {
    writeDocumentCookie(on);
    return;
  }
  if (!on) {
    await cookieStore.delete({ name, path: "/" });
    return;
  }
  await cookieStore.set({
    name,
    value: PURCHASE_MODE_COOKIE.on,
    path: "/",
    sameSite: "lax",
    expires: Date.now() + PURCHASE_MODE_COOKIE.maxAgeSeconds * 1000,
  });
}

/** O mesmo, sem a Cookie Store API (o Safari antes do 18.4). */
function writeDocumentCookie(on: boolean) {
  const { name, maxAgeSeconds } = PURCHASE_MODE_COOKIE;
  let cookie = `${name}=${PURCHASE_MODE_COOKIE.on}; Max-Age=${maxAgeSeconds}`;
  if (!on) cookie = `${name}=; Max-Age=0`;
  // biome-ignore lint/suspicious/noDocumentCookie: o Safari antes do 18.4 não tem a Cookie Store API
  document.cookie = `${cookie}; Path=/; SameSite=Lax`;
}
