// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WorkspaceHeader, type NoteSyncStatus } from "./workspace-header";

afterEach(cleanup);
function show(overrides: Partial<NoteSyncStatus> = {}) {
  const status: NoteSyncStatus = {
    isOnline: true,
    pendingCount: 0,
    conflictCount: 0,
    isSyncing: false,
    error: null,
    lastSyncedAt: null,
    onRetry: vi.fn(),
    onOpenConflicts: vi.fn(),
    ...overrides,
  };
  render(
    <WorkspaceHeader
      showEditingMode={false}
      isEditing={false}
      isSaving={false}
      hasUnsavedChanges={false}
      onChangeEditingMode={vi.fn()}
      onPreloadEditor={vi.fn()}
      syncStatus={status}
    />,
  );
  return status;
}
it("shows a passive compact synchronized indicator instead of a button", () => {
  show();
  const indicator = screen.getByRole("img", {
    name: "Synchronizacja notatek: Zsynchronizowano",
  });
  expect(indicator.tagName).toBe("SPAN");
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Zsynchronizowano");
});
it("keeps synchronization failures actionable", async () => {
  const status = show({ error: "Brak połączenia z serwerem", pendingCount: 2 });
  fireEvent.click(
    screen.getByRole("button", {
      name: /Synchronizacja notatek: Błąd synchronizacji/,
    }),
  );
  expect(await screen.findByText("Brak połączenia z serwerem")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  expect(status.onRetry).toHaveBeenCalledTimes(1);
});
it("keeps conflict resolution available from the compact status", async () => {
  const status = show({ conflictCount: 1, pendingCount: 1 });
  fireEvent.click(
    screen.getByRole("button", { name: /Synchronizacja notatek: Konflikt/ }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Rozwiąż konflikt" }),
  );
  expect(status.onOpenConflicts).toHaveBeenCalledTimes(1);
});
