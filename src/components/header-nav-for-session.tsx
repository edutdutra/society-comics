import { HeaderNav } from "@/components/header-nav";
import { Session } from "@/lib/session";

/**
 * Os links do cabeçalho para quem está usando: o Visitor só vê
 * "Publicações". Lê a sessão, então fica dentro de `<Suspense>`.
 */
export async function HeaderNavForSession() {
  const user = await Session.currentUser();
  return <HeaderNav signedIn={user !== null} />;
}
