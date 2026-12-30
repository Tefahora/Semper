import { expect, test } from "vitest";
import { kindOf, missing } from "./FileIcon";

test("a file gets the icon of its name, then of its end, then the plain one", () => {
  expect(missing()).toEqual([]);
  expect(kindOf("C:\\p\\src\\Orders.CS")).toBe("csharp");
  expect(kindOf("app/package.json")).toBe("nodejs");
  expect(kindOf("app/other.json")).toBe("json");
  expect(kindOf("app/Dockerfile")).toBe("docker");
  expect(kindOf(".env")).toBe("settings");
  expect(kindOf("notes.unknown")).toBe("file");
  expect(kindOf("CODEOWNERS")).toBe("file");
});
