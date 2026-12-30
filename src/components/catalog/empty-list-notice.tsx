import { BookCheckIcon, BookHeartIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { LIST_SCOPES } from "@/config/list-scopes";
import type { PersonalScope } from "@/server/schemas/catalog/catalog-query";

/** O ícone de cada lista: o mesmo do botão que traz a Publication para ela. */
const ICONS: Record<PersonalScope, LucideIcon> = {
  collection: BookCheckIcon,
  wishlist: BookHeartIcon,
};

type EmptyListNoticeProps = {
  scope: PersonalScope;
};

/** O aviso de que a lista pessoal está vazia, com o link para "Publicações". */
export function EmptyListNotice({ scope }: EmptyListNoticeProps) {
  const t = useTranslations(LIST_SCOPES[scope].messages);
  return (
    <EmptyState
      icon={ICONS[scope]}
      title={t("empty.title")}
      action={
        <Link
          href={LIST_SCOPES.catalog.path}
          className={buttonVariants({ className: "mt-2" })}
        >
          {t("empty.action")}
        </Link>
      }
    >
      <p>{t("empty.description")}</p>
    </EmptyState>
  );
}
