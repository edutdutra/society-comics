"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Onde os toasts aparecem, no canto superior direito; fica uma vez no
 * layout. O tema segue o `prefers-color-scheme`, como o resto do app, e as
 * cores vêm dos tokens: o cartão em `popover`, e só o ícone muda com o tipo
 * (ver "Toast" em docs/design-system.md).
 */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="system"
      position="top-right"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-primary" />,
        info: <InfoIcon className="size-4 text-muted-foreground" />,
        warning: (
          <TriangleAlertIcon className="size-4 text-pending-foreground" />
        ),
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: (
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "calc(var(--radius) + 4px)",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "font-sans text-sm shadow-card",
          // o "Desfazer": um botão primário, com 36px de altura
          actionButton:
            "h-9! rounded-lg! bg-primary! px-3! text-sm! font-medium! text-primary-foreground!",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
