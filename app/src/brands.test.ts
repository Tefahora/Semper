import { expect, test } from "vitest";
import extra from "../../agents/extra.json";
import { BRANDS, brandOf } from "./brands";

test("a model shows who makes it, not who sells it", () => {
  expect(brandOf("opencode/deepseek-v4.1-flash")).toBe("deepseek");
  expect(brandOf("openrouter/qwen/qwen3-coder")).toBe("qwen");
  expect(brandOf("openai/gpt-5.5")).toBe("openai");
  expect(brandOf("groq/llama-4-scout")).toBe("meta");
  expect(brandOf("openai/o3")).toBe("openai");
  expect(brandOf("deepseek-r1-distill-llama-70b")).toBe("deepseek");
  expect(brandOf("claude-haiku-4-5-20251001")).toBe("claude");
  expect(brandOf("mistral/devstral-small")).toBe("mistral");
  expect(brandOf("zai/glm-5")).toBe("zai");
  expect(brandOf("openrouter/mistralai/mistral-large")).toBe("mistral");
  expect(brandOf("groq/mixtral-8x7b")).toBe("mistral");
  expect(brandOf("stepfun/step-5")).toBe("stepfun");
  // Only words of its own: these say nothing of a maker.
  expect(brandOf("a/multi-step-agent")).toBeNull();
  expect(brandOf("a/supernova-1")).toBeNull();
});

test("an unknown model has no mark", () => {
  for (const model of ["default", "mock/m", "openai/something", "", null]) expect(brandOf(model)).toBeNull();
});

test("every agent that says its brand has a logo", () => {
  const brands = Object.values(extra).flatMap((agent) => ("brand" in agent && agent.brand ? [agent.brand] : []));
  expect(brands.length).toBeGreaterThan(20);
  expect(brands.filter((brand) => !(brand in BRANDS))).toEqual([]);
});
