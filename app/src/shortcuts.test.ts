import { expect, test, vi } from "vitest";
import { commandFor, GROUPS, isKept, pressed, resetShortcuts, setShortcut, shortcuts } from "./shortcuts";

// They are kept by the window, that tests do not have.
vi.mock("./preferences", () => {
  let current = { keys: {} };
  return {
    preferences: () => current,
    setPreferences: (change: object) => (current = { ...current, ...change }),
  };
});

const press = (key: string, shiftKey = false, altKey = false) =>
  commandFor({ key, code: "", shiftKey, altKey, ctrlKey: true, metaKey: false });

const none = { shiftKey: false, altKey: false, ctrlKey: true, metaKey: false };

test("each shortcut is in one group", () => {
  const listed = Object.values(GROUPS).flat();
  expect([...listed].sort()).toEqual(shortcuts().map(({ command }) => command).sort());
});

test("shortcuts match exact keys, on any keyboard", () => {
  expect(press("n")).toBe("new");
  expect(press("Tab", true)).toBe("previous");
  expect(press("M", true)).toBe("mode");
  expect(press("/", true)).toBe("help");
  expect(commandFor({ ...none, key: "²", code: "Backquote" })).toBe("terminal");
  expect(press("m")).toBeUndefined();
  // "+" and "0" without Shift, and "à" is the key of "0" in French.
  expect(press("+", true)).toBe("larger");
  expect(press("=")).toBe("larger");
  expect(press("0")).toBe("usual");
  expect(commandFor({ ...none, key: "à", code: "Digit0" })).toBe("usual");
  // AltGr reports Ctrl and Alt.
  expect(press("n", false, true)).toBeUndefined();
});

test("the user chooses the keys, and no two commands share them", () => {
  const keys = pressed({ ...none, key: "j", code: "KeyJ", altKey: true, ctrlKey: false })!;
  expect(keys).toBe("Alt+J");
  expect(setShortcut("new", keys)).toBeUndefined();
  expect(press("n")).toBeUndefined();
  expect(commandFor({ ...none, key: "J", code: "KeyJ", altKey: true, ctrlKey: false })).toBe("new");

  expect(setShortcut("search", "Ctrl+P")).toBe("files");
  expect(press("p")).toBe("search");
  expect(shortcuts().find(({ command }) => command === "files")).toMatchObject({ keys: "", changed: true });

  // Back to its usual keys, it takes them from the other one.
  expect(setShortcut("files")).toBe("search");
  expect(press("p")).toBe("files");
  resetShortcuts();
  expect(shortcuts().some(({ changed }) => changed)).toBe(false);
});

test("typing is no shortcut", () => {
  const plain = { ...none, ctrlKey: false };
  expect(pressed({ ...plain, key: "a", code: "KeyA" })).toBeNull();
  expect(pressed({ ...plain, key: "F6", code: "F6" })).toBe("F6");
  expect(pressed({ ...none, key: "Shift", code: "ShiftLeft", shiftKey: true })).toBeNull();
  expect(pressed({ ...none, key: "€", code: "KeyE", altKey: true })).toBeNull();
  expect(isKept("Ctrl+C")).toBe(true);
});
