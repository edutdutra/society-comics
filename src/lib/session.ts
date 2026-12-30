import { ObjectId } from "mongodb";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import type { CurrentUser } from "@/server/schemas/session/current-user";
import { getServices } from "@/server/services";
import { SessionCookie } from "@/server/session-cookie";

/**
 * Quem está usando o app, para as páginas (spec 0004, "Quem está usando").
 * Lê o cookie da sessão e a resolve pelo `SessionService`, uma vez por
 * requisição (`cache` do React). Resolver pode renovar a sessão no banco,
 * por isso não é `use cache`: quem chama fica dentro de `<Suspense>`.
 */
export class Session {
  /** O User da sessão, ou `null` para o Visitor. */
  static readonly currentUser = cache(async (): Promise<CurrentUser | null> => {
    const token = (await cookies()).get(SessionCookie.NAME)?.value;
    if (!token) return null;
    // com o Partial Prefetching, o cookie pode chegar já na
    // pré-renderização; o driver do Mongo lê o relógio (`new Date()`), que
    // só pode rodar durante a requisição
    await io();
    const { sessions } = await getServices();
    return sessions.resolve(token);
  });

  /** O id do User da sessão, como os services o recebem, ou `null`. */
  static async currentUserId(): Promise<ObjectId | null> {
    const user = await Session.currentUser();
    if (!user) return null;
    return new ObjectId(user.id);
  }
}
