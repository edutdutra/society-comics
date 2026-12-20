import { SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

type BeyondEndNoticeProps = {
  /** O endereço da primeira página, com a mesma busca. */
  href: string;
  totalPages: number;
};

/** O aviso de uma página além do fim da lista, com um link para a primeira. */
export function BeyondEndNotice({ href, totalPages }: BeyondEndNoticeProps) {
  const t = useTranslations("Catalog.beyondEnd");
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
      <p>{t("description", { totalPages })}</p>
    </EmptyState>
  );
}
