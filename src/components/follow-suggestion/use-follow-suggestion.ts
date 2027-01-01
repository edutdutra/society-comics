import { createContext, useContext } from "react";
import type { SuggestFollow } from "@/server/schemas/follow/follow-collection";

/** Mostra a sugestão de acompanhar a coleção, num toast com "Acompanhar". */
export type SuggestFollowFn = (collection: SuggestFollow) => void;

export const FollowSuggestionContext = createContext<SuggestFollowFn | null>(
  null,
);

/**
 * A sugestão de acompanhar uma coleção, do `FollowSuggestionProvider`. As
 * escritas na Collection a chamam com o `suggestFollow` da resposta.
 */
export function useFollowSuggestion(): SuggestFollowFn {
  const suggest = useContext(FollowSuggestionContext);
  if (!suggest) {
    throw new Error("useFollowSuggestion needs a FollowSuggestionProvider");
  }
  return suggest;
}
