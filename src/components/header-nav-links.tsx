import Link from "next/link";
import { useTranslations } from "next-intl";
import { LIST_SCOPES } from "@/config/list-scopes";

type HeaderNavLinksProps = {
  /** O endereço atual, para marcar o link dele; `null` enquanto não se sabe. */
  pathname: string | null;
};

/** Os links do cabeçalho, na ordem em que aparecem. */
const LINKS = [
  { key: "catalog", href: LIST_SCOPES.catalog.path },
  { key: "collection", href: LIST_SCOPES.collection.path },
  { key: "wishlist", href: LIST_SCOPES.wishlist.path },
] as const;

/** Os links das listas, "Publicações", "Minha coleção" e "Lista de desejos", com o da página atual marcado. */
export function HeaderNavLinks({ pathname }: HeaderNavLinksProps) {
  const t = useTranslations("Header.nav");
  return (
    <nav aria-label={t("label")} className="max-w-full overflow-x-auto">
      <ul className="flex gap-0.5 sm:gap-1">
        {LINKS.map(({ key, href }) => {
          let current: "page" | undefined;
          if (pathname === href) current = "page";
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={current}
                className="inline-flex h-11 items-center rounded-lg px-2 text-sm whitespace-nowrap sm:px-3 font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand-soft-foreground"
              >
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
