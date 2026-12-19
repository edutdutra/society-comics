import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

type PublicationBadgesProps = {
  isPreSale: boolean;
  pending: boolean;
  /** Com mais de uma capa, mostra quantas; sem o valor, o selo não aparece. */
  coverCount?: number;
  className?: string;
};

/** Os selos de uma Publication: pré-venda, pendente e, na lista, quantas capas tem. */
export function PublicationBadges({
  isPreSale,
  pending,
  coverCount = 1,
  className,
}: PublicationBadgesProps) {
  const t = useTranslations("Catalog");
  if (!isPreSale && !pending && coverCount <= 1) return null;

  return (
    <div className={cn("flex gap-1", className)}>
      {isPreSale && <Badge variant="presale">{t("preSale")}</Badge>}
      {pending && <Badge variant="pending">{t("pending")}</Badge>}
      {coverCount > 1 && (
        <Badge>{t("coverCount", { count: coverCount })}</Badge>
      )}
    </div>
  );
}
