import { expect, test } from "vitest";
import { guess, line, reach, settings, words } from "./connect";

test("a command line keeps its quoted words", () => {
  expect(words(`npx -y "C:\\My files\\a" 'b c' d"e f"`)).toEqual([
    "npx", "-y", "C:\\My files\\a", "b c", "de f",
  ]);
  for (const text of ["npx -y a", `node "C:\\My files\\a.js" --x`, "https://a.b/mcp"]) {
    expect(line(reach(text))).toBe(text);
  }
});

test("a server gets a name from what it is", () => {
  const name = (text: string) => guess(reach(text));
  expect(name("npx -y @modelcontextprotocol/server-filesystem C:\\a")).toBe("filesystem");
  expect(name("npx @playwright/mcp@latest")).toBe("playwright");
  expect(name("uvx mcp-server-git")).toBe("git");
  expect(name("https://mcp.linear.app/mcp")).toBe("linear");
});

test("the settings of other programs are understood", () => {
  const wanted = {
    name: "my-notes",
    reach: { type: "program", command: "npx", args: ["-y", "notes"] },
    secrets: { KEY: "x" },
  };
  const one = `"command": "npx", "args": ["-y", "notes"], "env": { "KEY": "x" }`;
  expect(settings(`{ "mcpServers": { "My Notes": { ${one} } } }`)).toEqual([wanted]);
  expect(settings(`"My Notes": { ${one} }`)).toEqual([wanted]);
  expect(settings(`{ ${one} }`)?.[0]?.name).toBe("notes");
  const remote = `{ "mcp": { "a": { "type": "remote", "url": "https://a.b", "headers": { "K": "v" } } } }`;
  expect(settings(remote)).toEqual([
    { name: "a", reach: { type: "address", url: "https://a.b" }, secrets: { K: "v" } },
  ]);
  for (const wrong of ["npx a", "[]", "{}", "12", `{ "a": 1 }`]) expect(settings(wrong)).toBeNull();
});
