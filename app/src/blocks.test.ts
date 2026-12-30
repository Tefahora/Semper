import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { expect, test } from "vitest";
import { blocks } from "./blocks";

const html = (text: string) =>
  renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, blocks], children: text })).replaceAll("\n", "");

test("a framed note keeps its words and loses its mark", () => {
  expect(html("> [!WARNING]\n> It **erases** all.")).toBe('<blockquote data-note="warning"><p>It <strong>erases</strong> all.</p></blockquote>');
  expect(html("> [!NOTE]\n>\n> Later.")).toBe('<blockquote data-note="note"><p>Later.</p></blockquote>');
  expect(html("> [!OTHER]\n> Text.")).toContain("[!OTHER]");
});

test("the few tags that agents use are drawn", () => {
  expect(html("Press <kbd>Ctrl</kbd> + <kbd>K</kbd>.")).toBe("<p>Press <kbd>Ctrl</kbd> + <kbd>K</kbd>.</p>");
  expect(html("| a |\n|---|\n| b<br>c |")).toMatch(/<td>b<br\/>c<\/td>/);
  expect(html("<details>\n<summary><b>More</b></summary>\n\nSome `code`.\n\n</details>\n\nAfter.")).toBe(
    "<details><summary>More</summary><p>Some <code>code</code>.</p></details><p>After.</p>",
  );
  expect(html("<details><summary>More</summary>Text</details>")).toBe("<details><summary>More</summary><p>Text</p></details>");
});

test("one inside the other", () => {
  const inner = "<details>\n<summary>In</summary>\n\nb\n\n</details>";
  expect(html(`<details>\n<summary>Out</summary>\n\n${inner}\n\nc\n\n</details>`)).toBe(
    "<details><summary>Out</summary><details><summary>In</summary><p>b</p></details><p>c</p></details>",
  );
});

test("any other tag, or one that is not closed, stays as written", () => {
  for (const text of ["A Vec<String> here", "<script>alert(1)</script>", "Press <kbd>Ctrl", '<kbd onclick="x()">K</kbd>', "<details>\n<summary>More</summary>\n\nText"])
    expect(html(text).replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"')).toContain(text.split("\n")[0]);
  expect(html("<script>alert(1)</script>")).not.toContain("<script");
});
