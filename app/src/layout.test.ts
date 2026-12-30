import { describe, expect, it } from "vitest";
import { readLayout, type Saved, start } from "./layout";

const some = start(1200, 800);
const read = (layout: unknown) => readLayout(JSON.stringify(layout));

describe("the layout at first", () => {
  it("fills the frame, even a narrow one", () => {
    for (const width of [1200, 200]) {
      const { root } = start(width, 800).grid as unknown as { root: { data: { size: number }[] } };
      expect(root.data.reduce((sum, { size }) => sum + size, 0)).toBe(width);
    }
  });
});

describe("what was saved", () => {
  it("comes back", () => expect(read(some)).toEqual(some));
  it("keeps the one in use when there were several", () => {
    expect(read({ now: "code", mine: [], saved: { code: some } })).toEqual(some);
    expect(read({ now: "chat", mine: [], saved: { code: some } })).toBeUndefined();
  });
  it("is nothing at first, or when it is broken", () => {
    for (const text of [null, "", "{", "[]", "3", '{"saved":3}']) expect(readLayout(text)).toBeUndefined();
  });
  it("is nothing when this version cannot show it", () => {
    const { chat: _, ...rest } = some.panels;
    expect(read({ ...some, panels: rest } as Saved)).toBeUndefined();
    expect(read({ ...some, panels: { ...some.panels, radio: { id: "radio" } } })).toBeUndefined();
  });
});
