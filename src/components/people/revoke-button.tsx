"use client";

import { UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRevoke } from "@/components/people/use-revoke";
import { Button } from "@/components/ui/button";

type RevokeButtonProps = {
  id: string;
  /** Como a pessoa aparece: o nome, ou o e-mail de quem ainda não entrou. */
  person: string;
};

/** "Remover acesso" de uma pessoa da lista. */
export function RevokeButton({ id, person }: RevokeButtonProps) {
  const t = useTranslations("People.list");
  const revoke = useRevoke(id, person);

  return (
    <Button
      variant="destructive"
      // no celular, numa linha própria: o nome e o e-mail ficam inteiros
      className="w-full sm:w-auto"
      disabled={revoke.isPending}
      aria-label={t("revokeLabel", { person })}
      onClick={() => revoke.mutate()}
    >
      <UserMinus aria-hidden="true" />
      {t("revoke")}
    </Button>
  );
}
