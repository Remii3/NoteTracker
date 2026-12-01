import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth";

export function NavigationPrefetch() {
  const { user } = useAuth();
  const client = useQueryClient();
  useEffect(() => {
    if (!user) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hovered: Element | null = null;
    let active = true;
    const pending = new Set<string>();
    const allowed = () =>
      navigator.onLine &&
      !(navigator as Navigator & { connection?: { saveData?: boolean } })
        .connection?.saveData;
    const find = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest("a[href], [data-prefetch-to]")
        : null;
    const targetOf = (element: Element) => {
      if (
        element.matches(
          '[download], [data-prefetch="false"], [disabled], [aria-disabled="true"]',
        ) ||
        element.closest('[contenteditable="true"]')
      )
        return null;
      if (
        element instanceof HTMLAnchorElement &&
        element.target &&
        element.target !== "_self"
      )
        return null;
      return (
        element.getAttribute("data-prefetch-to") ?? element.getAttribute("href")
      );
    };
    const prefetch = async (element: Element) => {
      if (!allowed()) return;
      const href = targetOf(element);
      if (!href || href.startsWith("#")) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (
        url.origin !== window.location.origin ||
        url.hash ||
        url.pathname === window.location.pathname
      )
        return;
      const key = url.pathname;
      if (pending.has(key)) return;
      pending.add(key);
      try {
        const { navigationTarget, prefetchPage } =
          await import("./prefetch-page");
        if (!active || !allowed()) return;
        const segments = navigationTarget(url.href, window.location.origin);
        if (segments) await prefetchPage(client, user.id, segments);
      } catch {
        /* A speculative request must never interrupt navigation. */
      } finally {
        pending.delete(key);
      }
    };
    const cancel = () => {
      clearTimeout(timer);
      hovered = null;
    };
    const over = (event: Event) => {
      const element = find(event.target);
      if (!element || element === hovered) return;
      cancel();
      hovered = element;
      timer = setTimeout(() => {
        if (active) void prefetch(element);
      }, 150);
    };
    const out = (event: PointerEvent) => {
      if (
        hovered &&
        (!(event.relatedTarget instanceof Node) ||
          !hovered.contains(event.relatedTarget))
      )
        cancel();
    };
    const immediate = (event: Event) => {
      const element = find(event.target);
      if (element) {
        cancel();
        void prefetch(element);
      }
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    document.addEventListener("focusin", immediate);
    document.addEventListener("touchstart", immediate, { passive: true });
    return () => {
      active = false;
      cancel();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("focusin", immediate);
      document.removeEventListener("touchstart", immediate);
    };
  }, [client, user]);
  return null;
}
