import { SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

/** O aviso de que a busca e os filtros não acharam nada, com um link que os limpa. */
export function NoResultsNotice() {
  const t = useTranslations("Catalog.noResults");
  return (
    <EmptyState
      icon={SearchXIcon}
      title={t("title")}
      action={
        <Link href="/" className={buttonVariants({ className: "mt-2" })}>
          {t("action")}
        </Link>
      }
    >
      <p>{t("description")}</p>
    </EmptyState>
  );
}
