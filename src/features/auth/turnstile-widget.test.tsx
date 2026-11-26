// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

vi.mock("@marsidev/react-turnstile", () => ({
  Turnstile: ({
    onError,
    onSuccess,
    onExpire,
  }: {
    onError: () => void;
    onSuccess: (token: string) => void;
    onExpire: () => void;
  }) => (
    <>
      <button onClick={onError}>Fail</button>
      <button onClick={() => onSuccess("valid-token")}>Verify</button>
      <button onClick={onExpire}>Expire</button>
    </>
  ),
}));

let TurnstileWidget: (typeof import("./turnstile-widget"))["TurnstileWidget"];
beforeAll(async () => {
  vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "test-key");
  ({ TurnstileWidget } = await import("./turnstile-widget"));
});
afterEach(cleanup);
afterAll(() => vi.unstubAllEnvs());

it("clears a previous failure after successful verification and invalidates expired tokens", () => {
  const onTokenChange = vi.fn();
  render(
    <TurnstileWidget
      action="login"
      resetKey={0}
      onTokenChange={onTokenChange}
    />,
  );
  fireEvent.click(screen.getByText("Fail"));
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByText("Verify"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(onTokenChange).toHaveBeenLastCalledWith("valid-token");
  fireEvent.click(screen.getByText("Expire"));
  expect(onTokenChange).toHaveBeenLastCalledWith(null);
});

it("does not carry a failure into a different action or reset", () => {
  const onTokenChange = vi.fn();
  const { rerender } = render(
    <TurnstileWidget
      action="login"
      resetKey={0}
      onTokenChange={onTokenChange}
    />,
  );
  fireEvent.click(screen.getByText("Fail"));
  rerender(
    <TurnstileWidget
      action="register"
      resetKey={0}
      onTokenChange={onTokenChange}
    />,
  );
  expect(screen.queryByRole("alert")).toBeNull();
  expect(onTokenChange).toHaveBeenLastCalledWith(null);
  fireEvent.click(screen.getByText("Fail"));
  rerender(
    <TurnstileWidget
      action="register"
      resetKey={1}
      onTokenChange={onTokenChange}
    />,
  );
  expect(screen.queryByRole("alert")).toBeNull();
});
