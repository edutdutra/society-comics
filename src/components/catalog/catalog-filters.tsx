"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { FilterSelect } from "@/components/filters/filter-select";
import { FilterToggle } from "@/components/filters/filter-toggle";
import { PurchaseModeSwitch } from "@/components/purchase-mode/purchase-mode-switch";
import {
  CHECKED_VALUES,
  type CheckedParam,
  LIST_PARAMS,
  OWNED_OPTIONS,
  type OwnedParam,
} from "@/config/list-params";
import {
  LIST_SCOPES,
  SORT_OPTIONS,
  type SortParam,
} from "@/config/list-scopes";
import { UrlUtils } from "@/lib/url-utils";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import type { FilterOptions } from "@/server/schemas/catalog/filter-options";

/** Os campos do formulário, com os nomes dos parâmetros do endereço. */
type FilterFields = {
  [LIST_PARAMS.publisherCollection]: string;
  [LIST_PARAMS.preSale]: boolean;
  [LIST_PARAMS.pending]: boolean;
  [LIST_PARAMS.owned]: string;
  [LIST_PARAMS.onOrder]: boolean;
  [LIST_PARAMS.nextPurchase]: boolean;
  [LIST_PARAMS.sort]: string;
};

type CatalogFiltersProps = {
  /** Os valores que existem na lista. */
  options: FilterOptions;
  /** A lista: dá o endereço e as ordens. */
  scope: CatalogScope;
  /** Se quem vê é um User: só ele filtra pela própria Collection. */
  signedIn: boolean;
  /** O que fica à esquerda da ordem (o total). */
  children?: ReactNode;
};

/**
 * Os filtros e a ordem da lista. Partem do endereço e, a cada mudança,
 * navegam para ele com só os campos preenchidos, mantendo a busca e
 * voltando à primeira página. Um filtro sem valores na lista não aparece,
 * "Tenho / Não tenho" só existe em "Publicações", para o User, "A
 * caminho", só em "Minha coleção", e "Próxima compra", só na "Lista de
 * desejos", onde as coleções acompanhadas vêm primeiro, num grupo
 * próprio. Para o User, a chave do Modo compra
 * fecha a linha, à direita: não é um filtro, e não entra no endereço.
 */
export function CatalogFilters({
  options,
  scope,
  signedIn,
  children,
}: CatalogFiltersProps) {
  const t = useTranslations("Catalog");
  const tSort = useTranslations("Catalog.sort");
  const { path, sorts } = LIST_SCOPES[scope];
  // a primeira ordem é o padrão: fica sem valor no endereço
  const [defaultSort, ...otherSorts] = sorts;
  const sortOption = (sort: SortParam) => ({
    value: sort,
    label: tSort(SORT_OPTIONS[sort].label),
  });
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
      const params = {
        [LIST_PARAMS.text]: searchParams.get(LIST_PARAMS.text),
        ...filled(fields),
      };
      router.push(UrlUtils.href(path, params), { scroll: false });
    });
    return () => subscription.unsubscribe();
  }, [watch, searchParams, router, path]);

  // os grupos só na Lista de desejos, e só com alguma acompanhada
  const grouped =
    scope === "wishlist" &&
    options.publisherCollections.some(({ followed }) => followed);
  const collections = options.publisherCollections.map(
    ({ code, name, followed }) => {
      let group: string | undefined;
      if (grouped && followed)
        group = t("filters.publisherCollection.followed");
      if (grouped && !followed) group = t("filters.publisherCollection.others");
      return { value: code, label: name, group };
    },
  );
  const ownedOptions = (Object.keys(OWNED_OPTIONS) as OwnedParam[]).map(
    (owned) => ({
      value: owned,
      label: t(`filters.owned.${OWNED_OPTIONS[owned].label}`),
    }),
  );

  return (
    <form className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start gap-2">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">{t("filters.legend")}</legend>
          {collections.length > 0 && (
            <FilterSelect
              {...register(LIST_PARAMS.publisherCollection)}
              label={t("filters.publisherCollection.label")}
              emptyOption={t("filters.publisherCollection.all")}
              options={collections}
              chosen={chosen[LIST_PARAMS.publisherCollection]}
              width="w-80"
            />
          )}
          {scope === "catalog" && signedIn && (
            <FilterSelect
              {...register(LIST_PARAMS.owned)}
              label={t("filters.owned.label")}
              emptyOption={t("filters.owned.all")}
              options={ownedOptions}
              chosen={chosen[LIST_PARAMS.owned]}
              width="w-60"
            />
          )}
          {scope === "collection" && (
            <FilterToggle
              {...register(LIST_PARAMS.onOrder)}
              label={t("filters.onOrder")}
            />
          )}
          {scope === "wishlist" && (
            <FilterToggle
              {...register(LIST_PARAMS.nextPurchase)}
              label={t("filters.nextPurchase")}
            />
          )}
          <FilterToggle
            {...register(LIST_PARAMS.preSale)}
            label={t("filters.preSale")}
          />
          <FilterToggle
            {...register(LIST_PARAMS.pending)}
            label={t("filters.pending")}
          />
        </fieldset>
        {signedIn && <PurchaseModeSwitch className="ml-auto" />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {children}
        <FilterSelect
          {...register(LIST_PARAMS.sort)}
          label={t("sort.label")}
          emptyOption={sortOption(defaultSort).label}
          options={otherSorts.map(sortOption)}
          chosen={chosen[LIST_PARAMS.sort]}
          highlight={false}
        />
      </div>
    </form>
  );
}

/** Os campos como estão no endereço. */
function fieldsFrom(params: URLSearchParams): FilterFields {
  const text = (name: keyof FilterFields) => params.get(name) ?? "";
  const checked = (name: CheckedParam) =>
    params.get(name) === CHECKED_VALUES[name];
  return {
    [LIST_PARAMS.publisherCollection]: text(LIST_PARAMS.publisherCollection),
    [LIST_PARAMS.preSale]: checked(LIST_PARAMS.preSale),
    [LIST_PARAMS.pending]: checked(LIST_PARAMS.pending),
    [LIST_PARAMS.owned]: text(LIST_PARAMS.owned),
    [LIST_PARAMS.onOrder]: checked(LIST_PARAMS.onOrder),
    [LIST_PARAMS.nextPurchase]: checked(LIST_PARAMS.nextPurchase),
    [LIST_PARAMS.sort]: text(LIST_PARAMS.sort),
  };
}

/** Só os campos preenchidos, como parâmetros do endereço; uma caixa marcada vai com o valor dela (`CHECKED_VALUES`). */
function filled(fields: Partial<FilterFields>): Record<string, string> {
  const entries = Object.entries(fields)
    .filter(([, value]) => value !== "" && value !== false)
    .map(([name, value]) => {
      if (value === true) return [name, CHECKED_VALUES[name as CheckedParam]];
      return [name, value];
    });
  return Object.fromEntries(entries);
}
