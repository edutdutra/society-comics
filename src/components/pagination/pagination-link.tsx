import { cn } from "cn";
import Link from "next/link";
import type { ReactNode } from "react";

const BOX =
  "inline-flex size-11 items-center justify-center rounded-lg border border-border text-sm font-medium [&_svg]:size-5";
const LINK = cn(
  BOX,
  "bg-card hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
);

type PaginationLinkProps = {
  /** Sem endereço, não há para onde ir: aparece apagado e não é link. */
  href: string | null;
  label: string;
  /** A página que está sendo vista. */
  current?: boolean;
  children: ReactNode;
};

/** Um botão da paginação: número de página, anterior ou próxima. */
export function PaginationLink({
  href,
  label,
  current = false,
  children,
}: PaginationLinkProps) {
  if (href === null) {
    return (
      <span aria-hidden="true" className={cn(BOX, "opacity-40")}>
        {children}
      </span>
    );
  }
  if (current) {
    return (
      <Link
        href={href}
        aria-label={label}
        aria-current="page"
        className={cn(
          LINK,
          "border-primary bg-primary text-primary-foreground hover:bg-primary",
        )}
      >
        {children}
      </Link>
    );
  }
  return (
    <Link href={href} aria-label={label} className={LINK}>
      {children}
    </Link>
  );
}
