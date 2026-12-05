// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ImagePreviewDialog } from "./image-preview-dialog";
import type { TopicImage } from "../types/topic-image";
afterEach(cleanup);
const image = {
  id: "one",
  originalFilename: "one.png",
  url: "/one.png",
  width: 100,
  height: 100,
} as TopicImage;
it("locks page requests and ignores completion after the preview closes", async () => {
  let resolve!: (id: string | null) => void;
  const request = vi.fn(
    () =>
      new Promise<string | null>((done) => {
        resolve = done;
      }),
  );
  const change = vi.fn();
  const { rerender } = render(
    <ImagePreviewDialog
      images={[image]}
      previewId="one"
      onPreviewChange={change}
      hasMore
      onRequestMore={request}
    />,
  );
  const next = screen.getByRole("button", { name: "Następne zdjęcie" });
  fireEvent.click(next);
  fireEvent.click(next);
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(request).toHaveBeenCalledOnce();
  expect((next as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Zamknij podgląd" }));
  await waitFor(() => expect(change).toHaveBeenCalledWith(null));
  rerender(
    <ImagePreviewDialog
      images={[image]}
      previewId={null}
      onPreviewChange={change}
      hasMore
      onRequestMore={request}
    />,
  );
  await act(async () => {
    resolve("two");
  });
  expect(change).not.toHaveBeenCalledWith("two");
});
it("opens the next image after a successful page request", async () => {
  const change = vi.fn();
  render(
    <ImagePreviewDialog
      images={[image]}
      previewId="one"
      onPreviewChange={change}
      hasMore
      onRequestMore={async () => "two"}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Następne zdjęcie" }));
  await waitFor(() => expect(change).toHaveBeenCalledWith("two"));
});
it("starts a fresh loading state after closing and reopening with an old request pending", async () => {
  let finish!: (id: string | null) => void;
  const request = vi.fn(
    () =>
      new Promise<string | null>((resolve) => {
        finish = resolve;
      }),
  );
  const change = vi.fn();
  const props = {
    images: [image],
    onPreviewChange: change,
    hasMore: true,
    onRequestMore: request,
  };
  const { rerender } = render(
    <ImagePreviewDialog {...props} previewId="one" />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Następne zdjęcie" }));
  rerender(<ImagePreviewDialog {...props} previewId={null} />);
  rerender(<ImagePreviewDialog {...props} previewId="one" />);
  expect(
    (
      screen.getByRole("button", {
        name: "Następne zdjęcie",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  await act(async () => {
    finish("two");
  });
  expect(change).not.toHaveBeenCalled();
});
it.each(["empty", "rejected"])(
  "shows a retry inside the preview after an %s request",
  async (outcome) => {
    const request = vi
      .fn()
      .mockImplementationOnce(() =>
        outcome === "empty"
          ? Promise.resolve(null)
          : Promise.reject(new Error("offline")),
      )
      .mockResolvedValueOnce("two");
    const change = vi.fn();
    render(
      <ImagePreviewDialog
        images={[image]}
        previewId="one"
        onPreviewChange={change}
        hasMore
        onRequestMore={request}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Następne zdjęcie" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Nie udało się wczytać",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
    await waitFor(() => expect(change).toHaveBeenCalledWith("two"));
  },
);
