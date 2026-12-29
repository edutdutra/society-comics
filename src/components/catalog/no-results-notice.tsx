import { SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

type NoResultsNoticeProps = {
  /** A página da lista, sem busca nem filtros. */
  href: string;
};

/** O aviso de que a busca e os filtros não acharam nada, com um link que os limpa. */
export function NoResultsNotice({ href }: NoResultsNoticeProps) {
  const t = useTranslations("Catalog.noResults");
  return (
    <EmptyState
      icon={SearchXIcon}
      title={t("title")}
      action={
        <Link href={href} className={buttonVariants({ className: "mt-2" })}>
          {t("action")}
        </Link>
      }
    >
      <p>{t("description")}</p>
    </EmptyState>
  );
}
