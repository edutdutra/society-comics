"use client";

import { BellOffIcon, BellPlusIcon, ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFollowCollection } from "@/components/catalog/use-follow-collection";
import { useUnfollowCollection } from "@/components/catalog/use-unfollow-collection";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FollowScope } from "@/server/schemas/follow/follow-collection";

type FollowCollectionButtonProps = {
  /** A Publisher Collection. */
  code: string;
  name: string;
  /** Se alguma Publication dela tem número: sem nenhuma, não há "Só as próximas". */
  numbered: boolean;
  /** Se quem usa já a acompanha. */
  followed: boolean;
};

/**
 * "Acompanhar coleção", que abre a escolha dos números que entram na
 * Lista de desejos, ou "Deixar de acompanhar", que mantém os desejos.
 * Muda na hora do toque e volta se a escrita falhar.
 */
export function FollowCollectionButton({
  code,
  name,
  numbered,
  followed,
}: FollowCollectionButtonProps) {
  const t = useTranslations("Follow");
  const { follow, isPending: following } = useFollowCollection(code, name);
  const { unfollow, isPending: unfollowing } = useUnfollowCollection(
    code,
    name,
  );
  let shown = followed;
  if (following) shown = true;
  if (unfollowing) shown = false;
  const busy = following || unfollowing;

  if (shown) {
    return (
      <Button variant="secondary" disabled={busy} onClick={unfollow}>
        <BellOffIcon aria-hidden="true" />
        {t("unfollow")}
      </Button>
    );
  }

  const scopes: FollowScope[] = ["all"];
  if (numbered) scopes.push("next");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="secondary" disabled={busy} />}
      >
        <BellPlusIcon aria-hidden="true" />
        {t("follow")}
        <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        {scopes.map((scope) => (
          <DropdownMenuItem
            key={scope}
            className="h-auto flex-col items-start gap-0.5 py-2 pointer-coarse:h-auto"
            onClick={() => follow(scope)}
          >
            <span className="font-medium">{t(`${scope}.label`)}</span>
            <span className="text-xs text-muted-foreground">
              {t(`${scope}.hint`)}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
