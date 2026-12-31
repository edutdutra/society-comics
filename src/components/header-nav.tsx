"use client";

import { usePathname } from "next/navigation";
import { HeaderNavLinks } from "@/components/header-nav-links";

type HeaderNavProps = {
  /** Se quem vê é um User: só ele vê os links das listas pessoais. */
  signedIn: boolean;
};

/**
 * Os links do cabeçalho com a página atual marcada. O endereço pode só
 * existir na requisição (uma rota com id): fica dentro de `<Suspense>`
 * (ver `HeaderNavForSession`).
 */
export function HeaderNav({ signedIn }: HeaderNavProps) {
  return <HeaderNavLinks pathname={usePathname()} signedIn={signedIn} />;
}
