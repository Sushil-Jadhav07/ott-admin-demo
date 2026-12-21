import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/ui";
import { useState } from "react";

export function Providers({ children }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 } } }));
  return <QueryClientProvider client={qc}><ToastProvider>{children}</ToastProvider></QueryClientProvider>;
}
