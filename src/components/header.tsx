import Form from "next/form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { HeaderNavForSession } from "@/components/header-nav-for-session";
import { HeaderNavLinks } from "@/components/header-nav-links";
import { SEARCH_FORM_CLASS, SearchForm } from "@/components/search/search-form";
import { SearchInput } from "@/components/search/search-input";
import { HeaderUser } from "@/components/user-menu/header-user";

/**
 * Cabeçalho de todas as páginas: a faixa de marca, o logotipo, os links
 * das listas a busca (ver `SearchForm`) e o menu do User (ou "Entrar", para o Visitor).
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
        {/* o menu do User ou "Entrar": vem antes dos links para, no celular, ficar ao lado do logotipo */}
        <Suspense>
          <HeaderUser />
        </Suspense>
        {/*
          o endereço e a sessão só existem na requisição: até lá,
          "Publicações" sem marca, o link que todos veem
        */}
        <Suspense
          fallback={<HeaderNavLinks pathname={null} signedIn={false} />}
        >
          <HeaderNavForSession />
        </Suspense>
        {/*
          a busca: numa rota com id, o endereço só existe na requisição, e
          até lá o formulário vai para "Publicações", o destino dela ali
        */}
        <Suspense
          fallback={
            <Form action="/" role="search" className={SEARCH_FORM_CLASS}>
              <SearchInput />
            </Form>
          }
        >
          <SearchForm />
        </Suspense>
      </div>
    </header>
  );
}
