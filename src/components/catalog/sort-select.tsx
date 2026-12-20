import { useTranslations } from "next-intl";
import { FilterSelect } from "@/components/filters/filter-select";
import { SubmitOnChange } from "@/components/filters/submit-on-change";
import { SEARCH_FORM_ID } from "@/components/header";
import type { CatalogSort } from "@/server/schemas/catalog/catalog-query";

/** O parâmetro do endereço com a ordem. */
export const SORT_PARAM = "ordem";

/** O valor de `ordem` no endereço para cada ordem. */
export const SORT_VALUES: Record<CatalogSort, string> = {
  recent: "recentes",
  title: "titulo",
  number: "numero",
};

type SortSelectProps = {
  sort: CatalogSort;
};

/**
 * O seletor da ordem, ao lado do total. Faz parte do formulário da busca e
 * o envia ao mudar. A ordem padrão vai com o valor vazio, que some do
 * endereço.
 */
export function SortSelect({ sort }: SortSelectProps) {
  const t = useTranslations("Catalog.sort");
  let value = "";
  if (sort !== "recent") value = SORT_VALUES[sort];

  return (
    <SubmitOnChange>
      <FilterSelect
        name={SORT_PARAM}
        form={SEARCH_FORM_ID}
        label={t("label")}
        display={t(sort)}
        active={false}
        emptyOption={t("recent")}
        options={[
          { value: SORT_VALUES.title, label: t("title") },
          { value: SORT_VALUES.number, label: t("number") },
        ]}
        value={value}
      />
    </SubmitOnChange>
  );
}
