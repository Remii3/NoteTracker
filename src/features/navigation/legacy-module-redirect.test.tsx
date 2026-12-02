// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, it } from "vitest";
import { LegacyModuleRedirect } from "./legacy-module-redirect";
afterEach(cleanup);
it.each([
  "/biology",
  "/biology/chapters/intro/first?from=today#note",
  "/biology/questions/history",
  "/biology/study/test/session",
])(
  "redirects %s preserving the full destination and navigation state",
  async (path) => {
    const router = createMemoryRouter(
      [
        { path: "/:legacyModuleSlug/*", element: <LegacyModuleRedirect /> },
        { path: "/m/:moduleSlug/*", element: <div>Module</div> },
      ],
      {
        initialEntries: [
          {
            pathname: path.split(/[?#]/)[0],
            search: path.includes("?") ? "?from=today" : "",
            hash: path.includes("#") ? "#note" : "",
            state: { moduleId: "id" },
          },
        ],
      },
    );
    render(<RouterProvider router={router} />);
    await waitFor(() =>
      expect(
        router.state.location.pathname +
          router.state.location.search +
          router.state.location.hash,
      ).toBe(`/m${path}`),
    );
    expect(router.state.location.state).toEqual({ moduleId: "id" });
    expect(router.state.historyAction).toBe("REPLACE");
  },
);
it("does not redirect a module named settings to the global settings page", async () => {
  const router = createMemoryRouter(
    [
      { path: "/m/:moduleSlug", element: <div>Module</div> },
      { path: "/settings", element: <div>Settings</div> },
    ],
    { initialEntries: ["/m/settings"] },
  );
  const view = render(<RouterProvider router={router} />);
  expect(view.getByText("Module")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/m/settings");
});
