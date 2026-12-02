// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SelectControl } from "./select-control";

afterEach(cleanup);

it("shows option labels and updates the form value after selection", async () => {
  function Form() {
    const [value, setValue] = useState("1");
    return (
      <form data-testid="form">
        <SelectControl
          aria-label="Ciężar tematu"
          name="workload"
          value={value}
          onValueChange={setValue}
          options={[
            { value: 1, label: "krótki" },
            { value: 4, label: "długi" },
          ]}
        />
      </form>
    );
  }
  render(<Form />);
  const trigger = screen.getByRole("combobox", { name: "Ciężar tematu" });
  expect(trigger.textContent).toContain("krótki");
  fireEvent.click(trigger);
  const option = await screen.findByRole("option", { name: "długi" });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
  expect(trigger.textContent).toContain("długi");
  expect(
    new FormData(screen.getByTestId("form") as HTMLFormElement).get("workload"),
  ).toBe("4");
});

it("does not open a disabled select", () => {
  const change = vi.fn();
  render(
    <SelectControl
      aria-label="Moduł"
      disabled
      value="biology"
      onValueChange={change}
      options={[{ value: "biology", label: "Biologia" }]}
    />,
  );
  fireEvent.click(screen.getByRole("combobox", { name: "Moduł" }));
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(change).not.toHaveBeenCalled();
});
