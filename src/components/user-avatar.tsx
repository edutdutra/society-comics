import { UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type UserAvatarProps = {
  /** O nome da conta Google; `null` se ela não informou ou ainda não entrou. */
  name: string | null;
  /** A foto da conta Google; sem ela, aparece a inicial do nome. */
  avatarUrl: string | null;
  className?: string;
};

/**
 * A foto de um User, ou a inicial do nome, ou o ícone de pessoa. É
 * decorativa: o nome ao lado diz de quem é.
 */
export function UserAvatar({ name, avatarUrl, className }: UserAvatarProps) {
  let fallback: ReactNode = <UserRound aria-hidden="true" className="size-4" />;
  if (name) fallback = name.charAt(0).toLocaleUpperCase("pt-BR");
  let image: ReactNode = null;
  if (avatarUrl) {
    // as fotos do Google recusam pedidos com `Referer` de outro site
    image = <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />;
  }
  return (
    <Avatar className={className}>
      {image}
      <AvatarFallback aria-hidden="true">{fallback}</AvatarFallback>
    </Avatar>
  );
}
