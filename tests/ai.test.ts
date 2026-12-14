import { describe, expect, it, vi } from "vitest";
import { chooseDinner } from "@/lib/ai/choose";
import { chooseDinnerUserMessage, parseChooseDinner, type ChooseDinnerInput } from "@/lib/ai/prompts/choose-dinner";

// Example input and output for the choose-dinner prompt (docs/PLANNER.md §5).
const input: ChooseDinnerInput = {
  date: "Tuesday 15 December",
  weather: "rain likely in the evening",
  people: [
    { name: "Kshitij", goal: "more_protein" },
    { name: "Mishti", goal: "toddler" },
  ],
  mood: null,
  candidates: [
    { id: "a", name: "Rajma Chawal", minutes: 60, facts: ["You said you love it.", "Rain is likely tomorrow evening, so something warm."] },
    { id: "b", name: "Moong Dal", minutes: 25, facts: ["Good for protein (Kshitij)."] },
    { id: "c", name: "Aloo Gobi", minutes: 30, facts: [] },
  ],
};
const exampleOutput = { dish_id: "a", reason: "A favourite, and warm comfort for a rainy evening." };
const fallback = { dish_id: "a", reason: "You said you love it." };

describe("choose-dinner prompt", () => {
  it("lists every candidate with its facts", () => {
    const msg = chooseDinnerUserMessage(input);
    expect(msg).toContain("id a: Rajma Chawal, about 60 min");
    expect(msg).toContain("fact: Good for protein (Kshitij).");
    expect(msg).toContain("Kshitij (more protein)");
  });

  it("accepts the example output", () => {
    expect(parseChooseDinner(exampleOutput, ["a", "b", "c"])).toEqual(exampleOutput);
  });

  it("rejects a dish that wasn't offered, or a missing reason", () => {
    expect(parseChooseDinner({ dish_id: "z", reason: "x" }, ["a", "b"])).toBeNull();
    expect(parseChooseDinner({ dish_id: "a" }, ["a"])).toBeNull();
    expect(parseChooseDinner({ dish_id: "a", reason: "x".repeat(200) }, ["a"])).toBeNull();
  });
});

describe("chooseDinner", () => {
  it("uses the model's pick when it is valid", async () => {
    const call = vi.fn().mockResolvedValue({ dish_id: "b", reason: "Quick and full of protein." });
    expect(await chooseDinner(input, fallback, call)).toEqual({ dish_id: "b", reason: "Quick and full of protein.", source: "ai" });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("retries once after a bad answer", async () => {
    const call = vi.fn().mockResolvedValueOnce({ dish_id: "nope", reason: "x" }).mockResolvedValueOnce(exampleOutput);
    expect(await chooseDinner(input, fallback, call)).toEqual({ ...exampleOutput, source: "ai" });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("falls back to the planner's pick after two failures", async () => {
    const call = vi.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(null);
    expect(await chooseDinner(input, fallback, call)).toEqual({ ...fallback, source: "fallback" });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("doesn't call the model without a key, or with one candidate", async () => {
    expect(await chooseDinner(input, fallback, null)).toEqual({ ...fallback, source: "fallback" });
    const call = vi.fn();
    await chooseDinner({ ...input, candidates: input.candidates.slice(0, 1) }, fallback, call);
    expect(call).not.toHaveBeenCalled();
  });
});
