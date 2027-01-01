"use client";

import { UserCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useApprove } from "@/components/people/use-approve";
import { useDismiss } from "@/components/people/use-dismiss";
import { Button } from "@/components/ui/button";

type AccessRequestActionsProps = {
  id: string;
  /** Como a pessoa aparece: o nome, ou o e-mail. */
  person: string;
};

/** "Aprovar" e "Dispensar" de um pedido de acesso. */
export function AccessRequestActions({
  id,
  person,
}: AccessRequestActionsProps) {
  const t = useTranslations("People.requests");
  const approve = useApprove(id, person);
  const dismiss = useDismiss(id, person);
  const busy = approve.isPending || dismiss.isPending;

  return (
    // no celular, numa linha própria, dividindo a largura do cartão
    <div className="flex w-full gap-2 sm:w-auto">
      <Button
        className="flex-1 sm:flex-none"
        disabled={busy}
        aria-label={t("approveLabel", { person })}
        onClick={() => approve.mutate()}
      >
        <UserCheck aria-hidden="true" />
        {t("approve")}
      </Button>
      <Button
        variant="secondary"
        className="flex-1 sm:flex-none"
        disabled={busy}
        aria-label={t("dismissLabel", { person })}
        onClick={() => dismiss.mutate()}
      >
        <X aria-hidden="true" />
        {t("dismiss")}
      </Button>
    </div>
  );
}
