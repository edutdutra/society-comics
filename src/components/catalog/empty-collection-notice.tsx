import { BookCheckIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

/** O aviso de que a Collection está vazia, com o link para "Publicações". */
export function EmptyCollectionNotice() {
  const t = useTranslations("MyCollection.empty");
  return (
    <EmptyState
      icon={BookCheckIcon}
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
