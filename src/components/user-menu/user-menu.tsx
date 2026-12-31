"use client";

import { LogOut, UsersRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import { useSignOut } from "@/components/user-menu/use-sign-out";

type UserMenuProps = {
  /** O nome da conta Google; `null` se ela não informou. */
  name: string | null;
  /** A foto da conta Google; sem ela, aparece a inicial do nome. */
  avatarUrl: string | null;
  /** Se é Admin: só ele vê "Pessoas". */
  isAdmin: boolean;
};

/** O User no cabeçalho: a foto e o nome, num menu com "Pessoas" (só Admin) e "Sair". */
export function UserMenu({ name, avatarUrl, isAdmin }: UserMenuProps) {
  const t = useTranslations("UserMenu");
  const signOut = useSignOut();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        openOnHover
        closeDelay={150}
        className="ml-auto inline-flex h-11 max-w-56 items-center gap-2 rounded-lg px-1.5 text-sm font-medium transition-colors hover:bg-brand-soft hover:text-brand-soft-foreground focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-brand-soft aria-expanded:text-brand-soft-foreground sm:order-last sm:pr-3"
      >
        <UserAvatar name={name} avatarUrl={avatarUrl} />
        <span className="sr-only truncate sm:not-sr-only">
          {name ?? t("account")}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {isAdmin && (
          <DropdownMenuLinkItem render={<Link href="/pessoas" />}>
            <UsersRound aria-hidden="true" />
            {t("people")}
          </DropdownMenuLinkItem>
        )}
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
