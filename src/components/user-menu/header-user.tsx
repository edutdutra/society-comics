import { SignInLink } from "@/components/user-menu/sign-in-link";
import { UserMenu } from "@/components/user-menu/user-menu";
import { Session } from "@/lib/session";

/**
 * A parte do cabeçalho que depende de quem está usando: o menu do User,
 * ou "Entrar" para o Visitor. Lê a sessão, então fica dentro de
 * `<Suspense>`, sem nada no lugar enquanto carrega.
 */
export async function HeaderUser() {
  const user = await Session.currentUser();
  if (!user) return <SignInLink />;
  return (
    <UserMenu
      name={user.name}
      avatarUrl={user.avatarUrl}
      isAdmin={user.role === "admin"}
    />
  );
}
