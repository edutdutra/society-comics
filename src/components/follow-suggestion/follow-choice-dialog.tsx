"use client";

import { useTranslations } from "next-intl";
import { useFollowCollection } from "@/components/catalog/use-follow-collection";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type {
  FollowScope,
  SuggestFollow,
} from "@/server/schemas/follow/follow-collection";

/** As escolhas, na ordem do menu de "Acompanhar coleção". */
const SCOPES: FollowScope[] = ["all", "next"];

type FollowChoiceDialogProps = {
  /** A coleção sugerida: sempre numerada, então as duas escolhas valem. */
  collection: SuggestFollow;
  onClose: () => void;
};

/**
 * A escolha de acompanhar uma coleção sugerida, num diálogo: "Todas que
 * faltam" ou "Só as próximas", como no menu de "Acompanhar coleção". Cada
 * escolha acompanha e fecha; o toast diz quantos números entraram.
 */
export function FollowChoiceDialog({
  collection,
  onClose,
}: FollowChoiceDialogProps) {
  const t = useTranslations("Follow");
  const { follow, isPending } = useFollowCollection(
    collection.code,
    collection.name,
  );

  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent closeLabel={t("suggestion.close")} className="max-w-sm">
        <DialogTitle className="pr-12">
          {t("suggestion.title", { collection: collection.name })}
        </DialogTitle>
        <p className="text-muted-foreground">{t("suggestion.description")}</p>
        <div className="flex flex-col gap-2">
          {SCOPES.map((scope) => (
            <button
              key={scope}
              type="button"
              disabled={isPending}
              onClick={() => {
                follow(scope);
                onClose();
              }}
              className="flex min-h-11 flex-col items-start gap-0.5 rounded-lg border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-brand-soft hover:text-brand-soft-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <span className="font-medium">{t(`${scope}.label`)}</span>
              <span className="text-xs text-muted-foreground">
                {t(`${scope}.hint`)}
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
