"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";

type ProvidersProps = { children: ReactNode };

/**
 * O que os componentes do cliente compartilham: o React Query, que conduz
 * as ações do front pela API (as mutations). As leituras continuam nos
 * Server Components (ADR 0003). Um cliente por aba, criado uma vez.
 */
export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
