import { useFormatter, useTranslations } from "next-intl";
import type { PublicationDetail } from "@/server/types/catalog";

type PublicationFactsProps = {
  publication: PublicationDetail;
};

/** Os dados da Publication, em rótulo e valor; um dado ausente aparece como "não informado". */
export function PublicationFacts({ publication }: PublicationFactsProps) {
  const t = useTranslations("Publication");
  const format = useFormatter();
  const { price, publisherCollection } = publication;

  // a data vem sem hora: formatada em UTC, não muda de dia com o fuso
  const releaseDate =
    publication.releaseDate &&
    format.dateTime(new Date(`${publication.releaseDate}T00:00:00Z`), {
      dateStyle: "long",
      timeZone: "UTC",
    });
  const priceSeen =
    price &&
    t("priceSeen", {
      price: format.number(price.cents / 100, {
        style: "currency",
        currency: price.currency,
      }),
      date: format.dateTime(price.seenAt, { dateStyle: "short" }),
    });
  let authors: string | null = null;
  if (publication.authors.length > 0) {
    authors = format.list(publication.authors, { type: "conjunction" });
  }

  const facts = [
    { key: "releaseDate", value: releaseDate },
    { key: "price", value: priceSeen },
    {
      key: "pages",
      value: publication.pages && format.number(publication.pages),
    },
    { key: "binding", value: publication.binding },
    { key: "authors", value: authors },
    { key: "publisherCollection", value: publisherCollection?.name ?? null },
    { key: "collectionNumber", value: publisherCollection?.number ?? null },
    { key: "editorial", value: publication.editorial },
  ] as const;

  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {facts.map(({ key, value }) => (
        <div key={key} className="flex flex-col gap-1">
          <dt className="text-xs font-semibold text-muted-foreground">
            {t(`facts.${key}`)}
          </dt>
          {value && <dd>{value}</dd>}
          {!value && (
            <dd className="text-muted-foreground">{t("notInformed")}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}
