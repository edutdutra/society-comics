import { useFormatter, useLocale, useTranslations } from "next-intl";
import { DateUtils } from "@/lib/date-utils";
import type { PublicationDetail } from "@/server/schemas/catalog/publication-detail";

type PublicationFactsProps = {
  publication: PublicationDetail;
};

/** Os dados da Publication, em rótulo e valor; um dado ausente aparece como "não informado". */
export function PublicationFacts({ publication }: PublicationFactsProps) {
  const t = useTranslations("Publication");
  const format = useFormatter();
  const locale = useLocale();
  const { publisherCollection } = publication;

  const releaseDate =
    publication.releaseDate &&
    DateUtils.toLongDate(publication.releaseDate, locale);
  let authors: string | null = null;
  if (publication.authors.length > 0) {
    authors = format.list<string>(publication.authors, { type: "conjunction" });
  }

  const facts = [
    { key: "releaseDate", value: releaseDate },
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
