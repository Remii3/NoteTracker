// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

// Use the real React adapter; replace only the external Cloudflare API.
let TurnstileWidget: (typeof import("./turnstile-widget"))["TurnstileWidget"];
beforeAll(async () => {
  vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "test-key");
  ({ TurnstileWidget } = await import("./turnstile-widget"));
});
afterAll(() => {
  cleanup();
  document.getElementById("cf-turnstile-script")?.remove();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("does not recreate the Cloudflare iframe on rerender, failure or successful verification", async () => {
  type Options = {
    callback: (token: string) => void;
    "error-callback": () => void;
  };
  const renderWidget = vi
    .fn<(container: HTMLElement, options: Options) => string>()
    .mockReturnValue("widget-id");
  const removeWidget = vi.fn();
  vi.stubGlobal("turnstile", { render: renderWidget, remove: removeWidget });
  const onTokenChange = vi.fn();
  const { rerender, unmount } = render(
    <TurnstileWidget
      action="login"
      resetKey={0}
      onTokenChange={onTokenChange}
    />,
  );
  await waitFor(() => expect(renderWidget).toHaveBeenCalledOnce());
  rerender(
    <TurnstileWidget
      action="login"
      resetKey={0}
      onTokenChange={onTokenChange}
    />,
  );
  const options = renderWidget.mock.calls[0][1];
  act(() => options["error-callback"]());
  act(() => options.callback("valid-token"));
  expect(onTokenChange).toHaveBeenLastCalledWith("valid-token");
  expect(renderWidget).toHaveBeenCalledOnce();
  expect(removeWidget).not.toHaveBeenCalled();
  unmount();
  expect(removeWidget).toHaveBeenCalledWith("widget-id");
});
