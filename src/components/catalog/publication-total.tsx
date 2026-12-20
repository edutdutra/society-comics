import { useTranslations } from "next-intl";

type PublicationTotalProps = {
  count: number;
};

/** "**128** publicações": quantas casam com a busca e os filtros. */
export function PublicationTotal({ count }: PublicationTotalProps) {
  const t = useTranslations("Catalog");
  return (
    <p className="text-sm text-muted-foreground">
      {t.rich("total", {
        count,
        strong: (chunks) => (
          <span className="font-semibold text-primary">{chunks}</span>
        ),
      })}
    </p>
  );
}
