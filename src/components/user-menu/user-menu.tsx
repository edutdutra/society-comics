"use client";

import { LogOut, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignOut } from "@/components/user-menu/use-sign-out";

type UserMenuProps = {
  /** O nome da conta Google; `null` se ela não informou. */
  name: string | null;
  /** A foto da conta Google; sem ela, aparece a inicial do nome. */
  avatarUrl: string | null;
};

/** O User no cabeçalho: a foto e o nome, num menu com "Sair". */
export function UserMenu({ name, avatarUrl }: UserMenuProps) {
  const t = useTranslations("UserMenu");
  const signOut = useSignOut();

  let fallback: ReactNode = <UserRound aria-hidden="true" className="size-4" />;
  if (name) fallback = name.charAt(0).toLocaleUpperCase("pt-BR");
  let image: ReactNode = null;
  if (avatarUrl) {
    // as fotos do Google recusam pedidos com `Referer` de outro site
    image = <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        openOnHover
        closeDelay={150}
        className="ml-auto inline-flex h-11 max-w-56 items-center gap-2 rounded-lg px-1.5 text-sm font-medium transition-colors hover:bg-brand-soft hover:text-brand-soft-foreground focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-brand-soft aria-expanded:text-brand-soft-foreground sm:order-last sm:pr-3"
      >
        <Avatar>
          {image}
          <AvatarFallback aria-hidden="true">{fallback}</AvatarFallback>
        </Avatar>
        <span className="sr-only truncate sm:not-sr-only">
          {name ?? t("account")}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          <LogOut aria-hidden="true" />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
