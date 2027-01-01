"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useCallback, useState } from "react";
import { toast } from "sonner";
import { FollowChoiceDialog } from "@/components/follow-suggestion/follow-choice-dialog";
import { FollowSuggestionContext } from "@/components/follow-suggestion/use-follow-suggestion";
import type { SuggestFollow } from "@/server/schemas/follow/follow-collection";

/**
 * A sugestão de acompanhar uma coleção, para a página inteira: o toast
 * "Acompanhar {coleção}?" traz o botão "Acompanhar", que abre a escolha
 * dos números. Fica no layout, e não no botão que marcou: o cartão de
 * "Minha coleção" pode sair da tela antes do toque. Ignorar é deixar o
 * toast sumir.
 */
export function FollowSuggestionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const t = useTranslations("Follow.suggestion");
  const [choosing, setChoosing] = useState<SuggestFollow | null>(null);

  const suggest = useCallback(
    (collection: SuggestFollow) => {
      toast.info(t("question", { collection: collection.name }), {
        action: { label: t("action"), onClick: () => setChoosing(collection) },
      });
    },
    [t],
  );

  return (
    <FollowSuggestionContext value={suggest}>
      {children}
      {choosing && (
        <FollowChoiceDialog
          key={choosing.code}
          collection={choosing}
          onClose={() => setChoosing(null)}
        />
      )}
    </FollowSuggestionContext>
  );
}
