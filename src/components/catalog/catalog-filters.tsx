import { useTranslations } from "next-intl";
import {
  type FilterOption,
  FilterSelect,
} from "@/components/filters/filter-select";
import { FilterToggle } from "@/components/filters/filter-toggle";
import { SubmitOnChange } from "@/components/filters/submit-on-change";
import { SEARCH_FORM_ID } from "@/components/header";
import type { CatalogQuery } from "@/server/schemas/catalog/catalog-query";
import type { FilterOptions } from "@/server/schemas/catalog/filter-options";

/** O parâmetro do endereço de cada filtro: o nome do campo no formulário. */
export const FILTER_PARAMS = {
  publisherCollection: "colecao",
  year: "ano",
  binding: "encadernacao",
  editorial: "linha",
  preSale: "pre-venda",
  pending: "pendentes",
} as const;

type SelectFilter = keyof Pick<
  typeof FILTER_PARAMS,
  "publisherCollection" | "year" | "binding" | "editorial"
>;

type CatalogFiltersProps = {
  /** Os valores que existem no Catalog. */
  options: FilterOptions;
  /** A busca atual, com os filtros escolhidos. */
  query: CatalogQuery;
};

/**
 * A linha de chips dos filtros. Os campos fazem parte do formulário da
 * busca, no cabeçalho, e o enviam assim que mudam. Um filtro sem valores no
 * Catalog não aparece.
 */
export function CatalogFilters({ options, query }: CatalogFiltersProps) {
  const t = useTranslations("Catalog.filters");
  const choices: Record<SelectFilter, FilterOption[]> = {
    publisherCollection: options.publisherCollections.map((collection) => ({
      value: collection.code,
      label: collection.name,
    })),
    year: options.years.map((year) => ({
      value: String(year),
      label: String(year),
    })),
    binding: options.bindings.map(asOption),
    editorial: options.editorials.map(asOption),
  };
  const chosen: Record<SelectFilter, string | undefined> = {
    publisherCollection: query.publisherCollection,
    year: query.year?.toString(),
    binding: query.binding,
    editorial: query.editorial,
  };
  const selects = (Object.keys(choices) as SelectFilter[]).filter(
    (filter) => choices[filter].length > 0,
  );

  return (
    <SubmitOnChange>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t("legend")}</legend>
        {selects.map((filter) => {
          const label = t(`${filter}.label`);
          const valueLabel = choices[filter].find(
            (option) => option.value === chosen[filter],
          )?.label;
          let display = label;
          if (valueLabel) display = t("active", { label, value: valueLabel });
          return (
            <FilterSelect
              key={filter}
              name={FILTER_PARAMS[filter]}
              form={SEARCH_FORM_ID}
              label={label}
              display={display}
              active={valueLabel !== undefined}
              emptyOption={t(`${filter}.all`)}
              options={choices[filter]}
              value={chosen[filter]}
            />
          );
        })}
        <FilterToggle
          name={FILTER_PARAMS.preSale}
          form={SEARCH_FORM_ID}
          label={t("preSale")}
          checked={query.preSale === true}
        />
        <FilterToggle
          name={FILTER_PARAMS.pending}
          form={SEARCH_FORM_ID}
          label={t("pending")}
          checked={query.pending === true}
        />
      </fieldset>
    </SubmitOnChange>
  );
}

function asOption(value: string): FilterOption {
  return { value, label: value };
}
