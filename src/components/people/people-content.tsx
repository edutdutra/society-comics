import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { AccessRequestList } from "@/components/people/access-request-list";
import { InviteForm } from "@/components/people/invite-form";
import { PeopleList } from "@/components/people/people-list";
import { Session } from "@/lib/session";
import { UrlUtils } from "@/lib/url-utils";
import { getServices } from "@/server/services";

/**
 * O que o Admin vê em "Pessoas": os pedidos de acesso (quando há), o
 * convite e quem tem acesso. O Visitor é
 * levado a `/entrar`, e o User comum vê a página de não encontrada. Lê a
 * sessão e o banco: fica dentro de `<Suspense>`.
 */
export async function PeopleContent() {
  // o driver do Mongo lê o relógio, que só pode rodar durante a requisição
  await io();
  const user = await Session.currentUser();
  if (!user) redirect(UrlUtils.href("/entrar", { voltar: "/pessoas" }));
  if (user.role !== "admin") notFound();
  const { users } = await getServices();
  const people = await users.people();

  return (
    <>
      <AccessRequestList requests={people.requests} />
      <InviteForm />
      <PeopleList people={people.users} currentUserId={user.id} />
    </>
  );
}
