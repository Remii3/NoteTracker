// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { TopicPage } from "./topic-page";
vi.mock("@/features/navigation/resource-route", () => ({
  useWorkspaceModuleId: () => "module",
}));
vi.mock("./workspace-breadcrumb", () => ({ WorkspaceBreadcrumb: () => null }));
vi.mock("./topic-section-navigation", () => ({
  TopicSectionNavigation: () => null,
}));
vi.mock("./topic-images-section", () => ({
  TopicImagesSection: () => <div>Zdjęcia dostępne</div>,
}));
vi.mock("@/features/questions/components/topic-questions-section", () => ({
  TopicQuestionsSection: () => <div>Pytania dostępne</div>,
}));
afterEach(cleanup);
const props = {
  chapter: { id: "chapter", title: "Rozdział" },
  topic: { id: "topic", title: "Temat", completed: false },
  content: {},
  chapters: [],
  isEditing: false,
  editorDirty: false,
  isSaving: false,
  richTextModule: null,
  loadChapterTopics: vi.fn(),
  onContentChange: vi.fn(),
  onSaveContent: vi.fn(),
  onToggleCompleted: vi.fn(),
  onAddContent: vi.fn(),
} as unknown as ComponentProps<typeof TopicPage>;
it("keeps independent sections accessible when note content fails and retries the note", () => {
  const retry = vi.fn();
  render(<TopicPage {...props} noteError="Błąd notatki" onRetryNote={retry} />);
  expect(screen.getByText("Błąd notatki")).toBeTruthy();
  expect(screen.getByText("Zdjęcia dostępne")).toBeTruthy();
  expect(screen.getByText("Pytania dostępne")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  expect(retry).toHaveBeenCalledOnce();
});
it("offers a retry instead of an endless skeleton when the editor chunk fails", () => {
  const retry = vi.fn();
  render(
    <TopicPage
      {...props}
      richTextError="Błąd edytora"
      onRetryRichText={retry}
    />,
  );
  expect(screen.getByText("Błąd edytora")).toBeTruthy();
  expect(screen.queryByLabelText("Ładowanie notatki")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  expect(retry).toHaveBeenCalledOnce();
});
it("disables completion while saving and uses a level two note heading", () => {
  render(<TopicPage {...props} isSaving />);
  expect(screen.getByRole("checkbox").getAttribute("aria-disabled")).toBe(
    "true",
  );
  expect(
    screen.getByRole("heading", { level: 2, name: "Notatka" }),
  ).toBeTruthy();
});
it("does not announce a saved note before its content and editor have loaded", () => {
  render(<TopicPage {...props} isEditing richTextModule={null} />);
  expect(screen.queryByText("Zapisano.")).toBeNull();
  expect(
    screen.getByRole("status", { name: "Ładowanie edytora" }),
  ).toBeTruthy();
});
