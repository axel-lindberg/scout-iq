import { rated } from "../test/fixtureDifficulty";
import { describe as explain, levelOf, readView, writeView } from "./difficulty";

describe("difficulty", () => {
  it("maps scores to five levels, 1.00 being medium", () => {
    expect([1.3, 1.2, 1.1, 1.0, 0.93, 0.9, 0.82, 0.6].map(levelOf)).toEqual([1, 1, 2, 3, 3, 4, 4, 5]);
  });

  it("reads and writes the URL, leaving defaults out", () => {
    expect(readView(new URLSearchParams())).toEqual({ mode: "overall", order: "easiest", teams: null });
    const v = readView(new URLSearchParams("mode=defence&order=hardest&teams=ars,%20CHE"));
    expect(v).toEqual({ mode: "defence", order: "hardest", teams: ["ARS", "CHE"] });
    expect(writeView(v).toString()).toBe("mode=defence&order=hardest&teams=ARS%2CCHE");
    expect(writeView({ mode: "overall", order: "easiest", teams: null }).toString()).toBe("");
    expect(readView(new URLSearchParams("mode=nonsense")).mode).toBe("overall");
  });

  it("explains a fixture with the numbers behind its colour", () => {
    const text = explain(rated("SUN", true, 1.4, 0.8), "attack");
    expect(text).toContain("Home v SUN FC: very easy (Attack)");
    expect(text).toContain("Attack 1.40 · xG for 2.06");
    expect(text).toContain("Defense 0.80 · xG against 1.76, clean sheet 17%");
  });
});
