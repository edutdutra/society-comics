"use client";

import { LogIn } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { UrlUtils } from "@/lib/url-utils";

/** A página de entrar, que traz de volta ao `voltar` depois de entrar. */
const SIGN_IN_PATH = "/entrar";

/**
 * "Entrar", no cabeçalho do Visitor: leva a `/entrar` com a página atual
 * (e a busca dela) em `voltar`. Em `/entrar`, fica no mesmo endereço,
 * para não perder o `voltar` que já está lá.
 */
export function SignInLink() {
  const t = useTranslations("Header");
  const pathname = usePathname();
  const search = useSearchParams().toString();
  let current = pathname;
  if (search) current = `${pathname}?${search}`;
  let href = UrlUtils.href(SIGN_IN_PATH, { voltar: current });
  if (pathname === SIGN_IN_PATH) href = current;

  return (
    <Link
      href={href}
      className={buttonVariants({ className: "ml-auto sm:order-last" })}
    >
      <LogIn aria-hidden="true" />
      {t("signIn")}
    </Link>
  );
}
