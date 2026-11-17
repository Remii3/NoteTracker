import { expect, it } from "vitest";
import { parseTimerSeconds } from "./flashcard-timer";
it("validates the persisted question timer range", () => {
  for (const value of ["0.01", "30", "601", "86400"])
    expect(parseTimerSeconds(value)).toBe(Number(value));
  for (const value of [
    "",
    " ",
    "0",
    "-1",
    "abc",
    "Infinity",
    "NaN",
    "86401",
    "1e100",
  ])
    expect(parseTimerSeconds(value)).toBeNull();
});
