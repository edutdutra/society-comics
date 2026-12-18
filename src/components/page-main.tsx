import { cn } from "cn";
import type { ComponentProps } from "react";

/** O conteúdo de uma página, abaixo do cabeçalho: largura máxima e margens do design system. */
export function PageMain({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8",
        className,
      )}
      {...props}
    />
  );
}
