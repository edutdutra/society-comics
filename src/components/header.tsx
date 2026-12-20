import Form from "next/form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { OmitEmptyFields } from "@/components/search/omit-empty-fields";
import { SearchField } from "@/components/search/search-field";
import { SearchInput } from "@/components/search/search-input";

/**
 * O `id` do formulário da busca. Os filtros e a ordem da página de
 * Publicações ficam fora dele, mas fazem parte dele pelo atributo `form`:
 * buscar mantém os filtros, e filtrar mantém a busca.
 */
export const SEARCH_FORM_ID = "busca-publicacoes";

/**
 * Cabeçalho de todas as páginas: a faixa de marca, o logotipo e a busca
 * das Publicações. A busca é um formulário GET para `/?busca=`, que
 * funciona sem JavaScript.
 */
export function Header() {
  const t = useTranslations("Header");
  return (
    <header className="border-t-4 border-primary">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg font-heading text-[22px] font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <span
            aria-hidden="true"
            className="inline-flex size-[34px] items-center justify-center rounded-[10px] bg-primary text-sm text-primary-foreground"
          >
            SC
          </span>
          {t("home")}
        </Link>
        <Form
          id={SEARCH_FORM_ID}
          action="/"
          role="search"
          className="w-full sm:w-auto sm:flex-1"
        >
          <OmitEmptyFields formId={SEARCH_FORM_ID} />
          {/* o endereço só existe na requisição: até lá, o campo vazio */}
          <Suspense fallback={<SearchInput />}>
            <SearchField />
          </Suspense>
        </Form>
      </div>
    </header>
  );
}
