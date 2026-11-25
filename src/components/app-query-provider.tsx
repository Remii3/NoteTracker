import { useEffect, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@/features/auth";
import { createQueryClient } from "@/lib/query-client";

export function AppQueryProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <UserQueryProvider key={user?.id ?? "anonymous"}>
      {children}
    </UserQueryProvider>
  );
}

function UserQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  useEffect(() => () => client.clear(), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
