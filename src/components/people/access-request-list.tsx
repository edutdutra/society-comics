import { useFormatter, useTranslations } from "next-intl";
import { AccessRequestActions } from "@/components/people/access-request-actions";
import { UserAvatar } from "@/components/user-avatar";
import type { AccessRequest } from "@/server/schemas/user/people";

type AccessRequestListProps = {
  /** Os pedidos, já na ordem da lista (o mais recente primeiro). */
  requests: AccessRequest[];
};

/**
 * "Pedidos de acesso": quem entrou com Google sem convite, com a foto, o
 * nome, o e-mail e a data da última tentativa, e "Aprovar" e "Dispensar".
 * Sem pedidos, a seção não aparece.
 */
export function AccessRequestList({ requests }: AccessRequestListProps) {
  const t = useTranslations("People.requests");
  const format = useFormatter();
  if (requests.length === 0) return null;

  return (
    <section aria-labelledby="requests-title" className="flex flex-col gap-3">
      <h2 id="requests-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <ul
        aria-labelledby="requests-title"
        className="flex flex-col divide-y divide-border rounded-xl bg-card shadow-card"
      >
        {requests.map((request) => {
          const display = request.name ?? request.email;
          return (
            <li
              key={request.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar
                  name={request.name}
                  avatarUrl={request.avatarUrl}
                  className="size-10"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="truncate text-sm font-semibold">{display}</p>
                  {request.name && (
                    <p className="truncate text-xs text-muted-foreground">
                      {request.email}
                    </p>
                  )}
                  {request.lastAttemptAt && (
                    <p className="text-xs text-muted-foreground">
                      {t("lastAttempt", {
                        date: format.dateTime(request.lastAttemptAt, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                      })}
                    </p>
                  )}
                </div>
              </div>
              <AccessRequestActions id={request.id} person={display} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
