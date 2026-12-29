"use client";

import { usePathname } from "next/navigation";
import { HeaderNavLinks } from "@/components/header-nav-links";

/**
 * Os links do cabeçalho com a página atual marcada. O endereço pode só
 * existir na requisição (uma rota com id): fica dentro de `<Suspense>`,
 * com os links sem marca de fallback.
 */
export function HeaderNav() {
  return <HeaderNavLinks pathname={usePathname()} />;
}
