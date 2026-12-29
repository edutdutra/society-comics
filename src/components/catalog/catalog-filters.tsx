"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { LIST_SCOPES, type SortParam } from "@/components/catalog/list-scopes";
import { FilterSelect } from "@/components/filters/filter-select";
import { FilterToggle } from "@/components/filters/filter-toggle";
import { UrlUtils } from "@/lib/url-utils";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import type { FilterOptions } from "@/server/schemas/catalog/filter-options";

/** Os campos do formulário, com os nomes dos parâmetros do endereço. */
type FilterFields = {
  colecao: string;
  "pre-venda": boolean;
  pendentes: boolean;
  ordem: string;
};

type CatalogFiltersProps = {
  /** Os valores que existem na lista. */
  options: FilterOptions;
  /** A lista: dá o endereço e as ordens. */
  scope: CatalogScope;
  /** O que fica à esquerda da ordem (o total). */
  children?: ReactNode;
};

/**
 * Os filtros e a ordem da lista. Partem do endereço e, a cada mudança,
 * navegam para ele com só os campos preenchidos, mantendo a busca e
 * voltando à primeira página. Um filtro sem valores na lista não aparece.
 */
export function CatalogFilters({
  options,
  scope,
  children,
}: CatalogFiltersProps) {
  const t = useTranslations("Catalog");
  const { path, sorts } = LIST_SCOPES[scope];
  const [defaultSort, ...otherSorts] = sorts;
  const sortLabels: Record<SortParam, string> = {
    adicionadas: t("sort.added"),
    recentes: t("sort.recent"),
    titulo: t("sort.title"),
    numero: t("sort.number"),
  };
  const router = useRouter();
  const searchParams = useSearchParams();
  // `values` acompanha o endereço, inclusive ao voltar no navegador
  const values = useMemo(() => fieldsFrom(searchParams), [searchParams]);
  const { register, watch } = useForm<FilterFields>({ values });
  const chosen = watch();

  // só as mudanças da pessoa: a que vem do endereço (`values`) não navega
  useEffect(() => {
    const subscription = watch((fields, { type }) => {
      if (type !== "change") return;
      const params = { busca: searchParams.get("busca"), ...filled(fields) };
      router.push(UrlUtils.href(path, params), { scroll: false });
    });
    return () => subscription.unsubscribe();
  }, [watch, searchParams, router, path]);

  const collections = options.publisherCollections.map(({ code, name }) => ({
    value: code,
    label: name,
  }));

  return (
    <form className="flex flex-col gap-6">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t("filters.legend")}</legend>
        {collections.length > 0 && (
          <FilterSelect
            {...register("colecao")}
            label={t("filters.publisherCollection.label")}
            emptyOption={t("filters.publisherCollection.all")}
            options={collections}
            chosen={chosen.colecao}
            width="w-80"
          />
        )}
        <FilterToggle {...register("pre-venda")} label={t("filters.preSale")} />
        <FilterToggle {...register("pendentes")} label={t("filters.pending")} />
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {children}
        <FilterSelect
          {...register("ordem")}
          label={t("sort.label")}
          emptyOption={sortLabels[defaultSort]}
          options={otherSorts.map((sort) => ({
            value: sort,
            label: sortLabels[sort],
          }))}
          chosen={chosen.ordem}
          highlight={false}
        />
      </div>
    </form>
  );
}

/** Os campos como estão no endereço. */
function fieldsFrom(params: URLSearchParams): FilterFields {
  const text = (name: keyof FilterFields) => params.get(name) ?? "";
  return {
    colecao: text("colecao"),
    "pre-venda": params.get("pre-venda") === "1",
    pendentes: params.get("pendentes") === "1",
    ordem: text("ordem"),
  };
}

/** Só os campos preenchidos, como parâmetros do endereço; uma caixa marcada vai como `1`. */
function filled(fields: Partial<FilterFields>): Record<string, string> {
  const entries = Object.entries(fields)
    .filter(([, value]) => value !== "" && value !== false)
    .map(([name, value]) => [name, value === true ? "1" : value]);
  return Object.fromEntries(entries);
}
