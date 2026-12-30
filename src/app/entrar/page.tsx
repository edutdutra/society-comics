import { Suspense } from "react";
import { PageMain } from "@/components/page-main";
import { SignInPanel } from "@/components/sign-in/sign-in-panel";

/**
 * Entrar: o botão "Entrar com Google", com os avisos de pedido pendente e
 * de falha. Quem já entrou vai direto ao destino (`voltar`).
 */
export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <PageMain className="items-center justify-center text-center">
      {/* lê a sessão: sem nada no lugar enquanto carrega */}
      <Suspense fallback={null}>
        <SignInPanel searchParams={searchParams} />
      </Suspense>
    </PageMain>
  );
}
