import { BookOpenIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";

/** O aviso de que o Catalog ainda não tem nenhuma Publication. */
export function EmptyCatalogNotice() {
  const t = useTranslations("Catalog.empty");
  return (
    <EmptyState icon={BookOpenIcon} title={t("title")}>
      <p>{t("description")}</p>
    </EmptyState>
  );
}
