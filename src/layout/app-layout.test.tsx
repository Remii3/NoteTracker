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
import { AppHeaderActions } from "./app-header-actions";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/features/preferences/components/in-app-review-reminder", () => ({
  InAppReviewReminder: () => null,
}));
vi.mock("@/features/auth/account-settings-sheet", () => ({
  AccountSettingsSheet: ({ open }: { open: boolean }) =>
    open ? <div>Account settings</div> : null,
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
      <AppHeaderActions>
        <button>{name} action</button>
      </AppHeaderActions>
      <main>{name} content</main>
    </AppLayout>
  );
}

it("preserves shell DOM and account settings when changing workspace", async () => {
  const router = createMemoryRouter([
    {
      Component: AppLayoutHost,
      children: [
        { path: "/", element: <Page name="Global" /> },
        { path: "/:moduleSlug", element: <Page name="Module" /> },
      ],
    },
  ]);
  render(<RouterProvider router={router} />);
  const logo = screen.getByRole("link", { name: "Sylabio" });
  const header = screen.getByRole("banner");
  fireEvent.click(screen.getByRole("button", { name: "Account" }));
  expect(screen.getByText("Account settings")).toBeTruthy();
  await act(() => router.navigate("/biology"));
  expect(screen.getByRole("link", { name: "Sylabio" })).toBe(logo);
  expect(screen.getByRole("banner")).toBe(header);
  expect(screen.getByText("Account settings")).toBeTruthy();
  expect(
    screen.getByRole("navigation", { name: "Module navigation" }),
  ).toBeTruthy();
  expect(screen.queryByText("Global links")).toBeNull();
  expect(screen.getByRole("button", { name: "Module action" })).toBeTruthy();
});

it("shows section skeletons during a lazy transition and keeps the shell mounted", async () => {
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
          path: "/:moduleSlug",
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
    transition = router.navigate("/biology");
  });
  expect(screen.getByRole("banner")).toBe(header);
  expect(
    screen.getByRole("status", { name: "Ładowanie nawigacji modułu" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("status", { name: "Ładowanie działań" }),
  ).toBeTruthy();
  expect(screen.getByRole("status", { name: "Ładowanie modułu" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Account" })).toBeTruthy();
  await act(async () => {
    finish();
    await transition;
  });
  expect(screen.queryByRole("status", { name: "Ładowanie modułu" })).toBeNull();
  expect(screen.getByText("Module content")).toBeTruthy();
  expect(screen.getByRole("banner")).toBe(header);
});
