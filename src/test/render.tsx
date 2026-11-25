import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as testingRender } from "@testing-library/react";
import type { ReactNode } from "react";

export function render(
  ui: ReactNode,
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  }),
) {
  return testingRender(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
