import { SearchIcon } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";

/**
 * Cabeçalho de todas as páginas: a faixa de marca, o logotipo e a busca
 * das Publicações. A busca é um formulário GET para `/?busca=`, que
 * funciona sem JavaScript.
 */
export function SiteHeader() {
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
        <Form action="/" role="search" className="w-full sm:w-auto sm:flex-1">
          <label htmlFor="site-search" className="sr-only">
            {t("searchLabel")}
          </label>
          <div className="relative">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="site-search"
              type="search"
              name="busca"
              placeholder={t("searchPlaceholder")}
              className="pl-10"
            />
          </div>
        </Form>
      </div>
    </header>
  );
}
