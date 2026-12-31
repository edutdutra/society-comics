import { cn } from "cn";
import { TruckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

type PublicationBadgesProps = {
  isPreSale: boolean;
  pending: boolean;
  /** Com mais de uma capa, mostra quantas; sem o valor, o selo não aparece. */
  coverCount?: number;
  /** A capa do cartão está a caminho (só em "Minha coleção"). */
  onOrder?: boolean;
  className?: string;
};

/**
 * Os selos de uma Publication: a caminho (em "Minha coleção"), pré-venda,
 * pendente e, na lista, quantas capas tem.
 */
export function PublicationBadges({
  isPreSale,
  pending,
  coverCount = 1,
  onOrder = false,
  className,
}: PublicationBadgesProps) {
  const t = useTranslations("Catalog");
  if (!onOrder && !isPreSale && !pending && coverCount <= 1) return null;

  return (
    <div className={cn("flex gap-1", className)}>
      {onOrder && (
        <Badge variant="onorder">
          <TruckIcon aria-hidden="true" />
          {t("onOrder")}
        </Badge>
      )}
      {isPreSale && <Badge variant="presale">{t("preSale")}</Badge>}
      {pending && <Badge variant="pending">{t("pending")}</Badge>}
      {coverCount > 1 && (
        <Badge>{t("coverCount", { count: coverCount })}</Badge>
      )}
    </div>
  );
}
