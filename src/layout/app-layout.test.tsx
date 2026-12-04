// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AppLayout, AppLayoutHost } from "./app-layout";
import { AppHeaderActions, AppHeaderCenter } from "./app-header-actions";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/features/theme", () => ({
  ThemeToggle: () => <button>Motyw</button>,
}));
afterEach(cleanup);

function Page({ name }: { name: string }) {
  return (
    <AppLayout
      onOpenHome={() => undefined}
      sidebar={<nav aria-label={`${name} navigation`}>{name} links</nav>}
      header={<span>{name} header</span>}
      accountMenu={(open) => <button onClick={open}>Account</button>}
    >
      <AppHeaderCenter>
        <nav aria-label={`${name} sections`}>Sections</nav>
      </AppHeaderCenter>
      <AppHeaderActions>
        <button>{name} action</button>
      </AppHeaderActions>
      <main>{name} content</main>
    </AppLayout>
  );
}

it("navigates to global settings without remounting the shell", async () => {
  const router = createMemoryRouter([
    {
      Component: AppLayoutHost,
      children: [
        { path: "/", element: <Page name="Global" /> },
        { path: "/settings", element: <Page name="Settings" /> },
        { path: "/m/:moduleSlug", element: <Page name="Module" /> },
      ],
    },
  ]);
  render(<RouterProvider router={router} />);
  const logo = screen.getByRole("link", { name: "Sylabio" });
  const header = screen.getByRole("banner");
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
  });
  expect(router.state.location.pathname).toBe("/settings");
  expect(screen.getByText("Settings content")).toBeTruthy();
  await act(() => router.navigate("/m/biology"));
  expect(screen.getByRole("link", { name: "Sylabio" })).toBe(logo);
  expect(screen.getByRole("banner")).toBe(header);
  expect(
    screen.getByRole("navigation", { name: "Module navigation" }),
  ).toBeTruthy();
  expect(screen.queryByText("Global links")).toBeNull();
  const action = screen.getByRole("button", { name: "Module action" });
  const sections = screen.getByRole("navigation", { name: "Module sections" });
  expect(action.closest("header")).toBe(header);
  expect(sections.closest("header")).toBe(header);
  expect(sections.parentElement).not.toBe(action.parentElement);
  expect(
    screen.queryByRole("navigation", { name: "Global sections" }),
  ).toBeNull();
});

it("keeps available controls and content visible during a lazy transition", async () => {
  let finish!: () => void;
  const lazy = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const router = createMemoryRouter([
    {
      Component: AppLayoutHost,
      children: [
        { path: "/", element: <Page name="Global" /> },
        {
          path: "/m/:moduleSlug",
          lazy: async () => {
            await lazy;
            return { element: <Page name="Module" /> };
          },
        },
      ],
    },
  ]);
  render(<RouterProvider router={router} />);
  const header = screen.getByRole("banner");
  let transition!: Promise<void>;
  await act(async () => {
    transition = router.navigate("/m/biology");
  });
  expect(screen.getByRole("banner")).toBe(header);
  expect(
    screen.queryByRole("status", { name: "Ładowanie nawigacji modułu" }),
  ).toBeNull();
  expect(
    screen.queryByRole("status", { name: "Ładowanie działań" }),
  ).toBeNull();
  expect(screen.queryByRole("status", { name: "Ładowanie modułu" })).toBeNull();
  expect(screen.getByRole("button", { name: "Global action" })).toBeTruthy();
  expect(screen.getByText("Global content")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Account" })).toBeTruthy();
  await act(async () => {
    finish();
    await transition;
  });
  expect(screen.queryByRole("status", { name: "Ładowanie modułu" })).toBeNull();
  expect(screen.getByText("Module content")).toBeTruthy();
  expect(screen.getByRole("banner")).toBe(header);
});
