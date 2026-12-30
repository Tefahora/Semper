import { expect, test } from "vitest";
import { fileFinder, fileLink } from "./links";

test("file links in every form agents write", () => {
  expect(fileLink("src/a.ts:12")).toEqual({ path: "src/a.ts", line: 12 });
  expect(fileLink("a.ts:12:5")).toEqual({ path: "a.ts", line: 12 });
  expect(fileLink("src/a.ts#L3-L9")).toEqual({ path: "src/a.ts", line: 3 });
  expect(fileLink("C:\\p\\a.ts:7")).toEqual({ path: "C:\\p\\a.ts", line: 7 });
  expect(fileLink("file:///C:/my%20p/a.ts")).toEqual({ path: "C:/my p/a.ts" });
  expect(fileLink("Makefile")).toEqual({ path: "Makefile" });
});

test("other links are not files", () => {
  for (const href of ["https://a.b", "mailto:a@b.c", "javascript:alert(1)", "#top", ""]) {
    expect(fileLink(href)).toBeNull();
  }
});

test("words that name a file of the project", () => {
  const find = fileFinder(["src/a.ts", "lib/a.ts", "src/cart.js", "a.ts", "x/b.ts", "y/b.ts", "D:/other/c.ts"], "C:\\p");
  expect(find("cart.js:4")).toEqual({ path: "src/cart.js", line: 4 });
  expect(find("./SRC\\cart.js")).toEqual({ path: "src/cart.js" });
  expect(find("C:\\p\\lib\\a.ts")).toEqual({ path: "lib/a.ts" });
  expect(find("a.ts")).toEqual({ path: "a.ts" });
  expect(find("D:\\other\\c.ts")).toEqual({ path: "D:/other/c.ts" });
  for (const words of ["b.ts", "npm test", "z/cart.js", ""]) expect(find(words)).toBeNull();
});

test("files told from the name of their project, when two are compared", () => {
  const find = fileFinder(["a.ts", "both.ts", "D:/web/other/b.ts", "D:/web/other/both.ts"], "C:\\mine");
  expect(find("mine/a.ts:3")).toEqual({ path: "a.ts", line: 3 });
  expect(find("mine/both.ts")).toEqual({ path: "both.ts" });
  expect(find("other/both.ts")).toEqual({ path: "D:/web/other/both.ts" });
  expect(find("mine/b.ts")).toBeNull();
});

test("copies in a hidden folder do not hide the file that is meant", () => {
  const find = fileFinder(["app/src/z.ts", ".agent/copy/app/src/z.ts", ".github/ci.yml"], "C:\\p");
  expect(find("src/z.ts:2")).toEqual({ path: "app/src/z.ts", line: 2 });
  expect(find("z.ts")).toEqual({ path: "app/src/z.ts" });
  expect(find(".github/ci.yml")).toEqual({ path: ".github/ci.yml" });
});
