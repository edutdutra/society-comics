import { BellPlusIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { LIST_SCOPES } from "@/config/list-scopes";

/**
 * O aviso da "Próxima compra" sem coleções acompanhadas: explica como
 * acompanhar uma, com o link para "Publicações".
 */
export function NoFollowedNotice() {
  const t = useTranslations("Catalog.noFollowed");
  return (
    <EmptyState
      icon={BellPlusIcon}
      title={t("title")}
      action={
        <Link
          href={LIST_SCOPES.catalog.path}
          className={buttonVariants({ className: "mt-2" })}
        >
          {t("action")}
        </Link>
      }
    >
      <p>{t("description")}</p>
    </EmptyState>
  );
}
