// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider, useBlocker } from "react-router";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { OverviewDescription } from "./overview-description";
import { overviewKeys } from "@/lib/query-keys";
import { AppHeaderActionsProvider } from "@/layout/app-header-actions";

afterEach(cleanup);

function setup(description = "", read?: () => Promise<string>) {
  const repository = {
    read: read ? vi.fn(read) : vi.fn().mockResolvedValue(description),
    save: vi.fn().mockImplementation(async (_scope, _id, text) => text.trim()),
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Page() {
    const [editing, setEditing] = useState(false);
    const [blocked, setBlocked] = useState(false);
    const [headerTarget, setHeaderTarget] = useState<HTMLDivElement | null>(
      null,
    );
    const blocker = useBlocker(blocked);
    return (
      <AppHeaderActionsProvider target={headerTarget}>
        <div ref={setHeaderTarget} />
        <OverviewDescription
          userId="user"
          scope="module"
          resourceId="module"
          repository={repository}
          editing={editing}
          onEditingChange={setEditing}
          navigationBlocker={blocker}
          onNavigationGuardChange={setBlocked}
        />
      </AppHeaderActionsProvider>
    );
  }
  const router = createMemoryRouter([
    {
      path: "/",
      element: <Page />,
    },
    { path: "/other", element: <p>Inna strona</p> },
  ]);
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { repository, client, router };
}

it("keeps the mode toggle available before the description arrives", async () => {
  let resolve!: (description: string) => void;
  const pending = new Promise<string>((done) => {
    resolve = done;
  });
  setup("", () => pending);
  fireEvent.click(screen.getByRole("button", { name: "Włącz tryb edycji" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Włącz tryb edycji" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await act(async () => {
    resolve("Opis po pobraniu");
  });
  expect(
    (
      (await screen.findByRole("textbox", {
        name: "Opis modułu",
      })) as HTMLTextAreaElement
    ).value,
  ).toBe("Opis po pobraniu");
});

it("adds a short description and keeps the saved value in the user cache", async () => {
  const { repository, client } = setup();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(
    await screen.findByRole("button", { name: "Włącz tryb edycji" }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  const save = screen.getByRole("button", { name: "Zapisz opis" });
  expect(save.hasAttribute("disabled")).toBe(true);
  const field = screen.getByRole("textbox", { name: "Opis modułu" });
  expect(field.getAttribute("maxlength")).toBe("1000");
  fireEvent.change(field, { target: { value: "Zakres egzaminu" } });
  fireEvent.click(save);
  await waitFor(() => expect(save.hasAttribute("disabled")).toBe(true));
  expect(repository.save).toHaveBeenCalledWith(
    "module",
    "module",
    "Zakres egzaminu",
  );
  fireEvent.click(screen.getByRole("button", { name: "Włącz tryb podglądu" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByText("Zakres egzaminu")).toBeTruthy();
  expect(
    client.getQueryData(overviewKeys.description("user", "module", "module")),
  ).toBe("Zakres egzaminu");
});

it("keeps failed edits for retry and allows removing an existing description", async () => {
  const { repository } = setup("Stary opis");
  repository.save.mockRejectedValueOnce(new Error("Brak połączenia"));
  fireEvent.click(
    await screen.findByRole("button", { name: "Włącz tryb edycji" }),
  );
  const field = screen.getByRole("textbox", { name: "Opis modułu" });
  fireEvent.change(field, { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz opis" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Brak połączenia",
  );
  expect((field as HTMLTextAreaElement).value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Zapisz opis" }));
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Zapisz opis" })
        .hasAttribute("disabled"),
    ).toBe(true),
  );
  fireEvent.click(screen.getByRole("button", { name: "Włącz tryb podglądu" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByText("Stary opis")).toBeNull();
});

it("asks before discarding edited text", async () => {
  setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Włącz tryb edycji" }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Opis modułu" }), {
    target: { value: "Szkic" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Włącz tryb podglądu" }));
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Kontynuuj edycję" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(
    (
      screen.getByRole("textbox", {
        name: "Opis modułu",
      }) as HTMLTextAreaElement
    ).value,
  ).toBe("Szkic");
});

it("uses the workspace navigation guard before leaving an edited description", async () => {
  const { router } = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Włącz tryb edycji" }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Opis modułu" }), {
    target: { value: "Szkic" },
  });
  await act(async () => {
    await router.navigate("/other");
  });
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/");
  fireEvent.click(screen.getByRole("button", { name: "Odrzuć zmiany" }));
  expect(await screen.findByText("Inna strona")).toBeTruthy();
});
