import { expect, it } from "vitest";
import { t } from "./strings";
import { pageAsked } from "./understand";

it("shows a request of the page of a project in a few words", () => {
  expect(pageAsked(t.projectRequest)).toBe(t.understand);
  expect(pageAsked(t.blockRequest("The core", "app/core"))).toContain("The core");
  expect(pageAsked("How does it start?")).toBeNull();
});
