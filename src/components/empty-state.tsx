import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  /** A explicação, abaixo do título. */
  children: ReactNode;
  /** Um botão ou link, quando há o que fazer. */
  action?: ReactNode;
};

/** Aviso de lista vazia: ícone, título, explicação e, se houver, uma ação. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <Icon aria-hidden="true" className="size-10 text-muted-foreground" />
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex max-w-md flex-col items-center gap-3 text-muted-foreground">
        {children}
      </div>
      {action}
    </div>
  );
}
