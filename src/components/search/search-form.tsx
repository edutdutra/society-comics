"use client";

import Form from "next/form";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LIST_SCOPES } from "@/components/catalog/list-scopes";

type SearchFormProps = {
  children: ReactNode;
};

/** A largura do formulário da busca: no celular, a linha inteira. */
export const SEARCH_FORM_CLASS = "w-full sm:w-auto sm:flex-1";

/** Os endereços das listas, que buscam em si mesmas. */
const LIST_PATHS: string[] = Object.values(LIST_SCOPES).map(({ path }) => path);

/**
 * O formulário GET da busca (`?busca=`), que funciona sem JavaScript. Numa
 * lista, busca nela mesma ("Minha coleção" busca na Collection); fora
 * delas, em "Publicações". O endereço pode só existir na requisição: fica
 * dentro de `<Suspense>`, com o formulário para "Publicações" de fallback.
 */
export function SearchForm({ children }: SearchFormProps) {
  const pathname = usePathname();
  let action = LIST_SCOPES.catalog.path;
  if (LIST_PATHS.includes(pathname)) action = pathname;
  return (
    <Form action={action} role="search" className={SEARCH_FORM_CLASS}>
      {children}
    </Form>
  );
}
