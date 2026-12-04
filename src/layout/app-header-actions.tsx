import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

const AppHeaderCenterContext = createContext<HTMLElement | null>(null);

const AppHeaderActionsContext = createContext<HTMLElement | null>(null);

export function AppHeaderActionsProvider({
  target,
  centerTarget = null,
  children,
}: {
  target: HTMLElement | null;
  centerTarget?: HTMLElement | null;
  children: ReactNode;
}) {
  return (
    <AppHeaderActionsContext.Provider value={target}>
      <AppHeaderCenterContext.Provider value={centerTarget}>
        {children}
      </AppHeaderCenterContext.Provider>
    </AppHeaderActionsContext.Provider>
  );
}

export function AppHeaderActions({ children }: { children: ReactNode }) {
  const target = useContext(AppHeaderActionsContext);
  return target ? createPortal(children, target) : null;
}

export function AppHeaderCenter({ children }: { children: ReactNode }) {
  const target = useContext(AppHeaderCenterContext);
  return target ? createPortal(children, target) : null;
}
