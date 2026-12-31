import { useTranslations } from "next-intl";
import { RevokeButton } from "@/components/people/revoke-button";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-avatar";
import type { Person } from "@/server/schemas/user/people";

type PeopleListProps = {
  /** Quem tem acesso, já na ordem da lista. */
  people: Person[];
  /** Quem vê a página: a própria linha não tem ações. */
  currentUserId: string;
};

/**
 * Quem tem acesso: a foto e o nome (ou só o e-mail, de quem ainda não
 * entrou), as marcas "Convidado" e "Administrador" e "Remover acesso",
 * menos na própria linha.
 */
export function PeopleList({ people, currentUserId }: PeopleListProps) {
  const t = useTranslations("People.list");
  return (
    <section aria-labelledby="people-title" className="flex flex-col gap-3">
      <h2 id="people-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <ul
        aria-labelledby="people-title"
        className="flex flex-col divide-y divide-border rounded-xl bg-card shadow-card"
      >
        {people.map((person) => {
          const self = person.id === currentUserId;
          const display = person.name ?? person.email;
          return (
            <li
              key={person.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar
                  name={person.name}
                  avatarUrl={person.avatarUrl}
                  className="size-10"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <span className="truncate">{display}</span>
                    {self && (
                      <span className="font-normal text-muted-foreground">
                        {t("you")}
                      </span>
                    )}
                    {person.status === "invited" && (
                      <Badge variant="muted">{t("invited")}</Badge>
                    )}
                    {person.role === "admin" && <Badge>{t("admin")}</Badge>}
                  </p>
                  {person.name && (
                    <p className="truncate text-xs text-muted-foreground">
                      {person.email}
                    </p>
                  )}
                </div>
              </div>
              {!self && <RevokeButton id={person.id} person={display} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
