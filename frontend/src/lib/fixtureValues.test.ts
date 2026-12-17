import { FDR_TEAMS, rated } from "../test/fixtureDifficulty";
import { blankValue, cutsFor, describeFixture, formatRun, formatValue, levelFor, runOf, sortByRun, valueOf } from "./fixtureValues";

const order = (mode: "overall" | "attack" | "defence", o: "easiest" | "hardest" = "easiest") =>
  sortByRun(FDR_TEAMS, mode, o).map((t) => t.short_name);

describe("fixture values", () => {
  it("measures goal difference, xG and clean-sheet chance per fixture", () => {
    const f = rated("SUN", true, 1.4, 0.8); // xG 2.06, conceded 1.76
    expect(valueOf(f, "overall")).toBeCloseTo(0.294, 3);
    expect(valueOf(f, "attack")).toBeCloseTo(2.058, 3);
    expect(valueOf(f, "defence")).toBeCloseTo(Math.exp(-1.764), 3);
    expect([formatValue(0.294, "overall"), formatValue(-0.04, "overall"), formatValue(-0.3, "overall")]).toEqual(["+0.3", "0.0", "−0.3"]);
    expect(formatValue(2.058, "attack")).toBe("2.1");
    expect(formatValue(0.171, "defence")).toBe("17%");
  });

  it("adds a run up: a double counts twice, a blank adds nothing", () => {
    const liv = FDR_TEAMS.find((t) => t.short_name === "LIV");
    const sun = FDR_TEAMS.find((t) => t.short_name === "SUN");
    if (!liv || !sun) throw new Error("fixture");
    expect(runOf(liv, "attack")).toBeCloseTo(3.9 * 1.47, 6); // four matches
    expect(runOf(sun, "attack")).toBeCloseTo(1.7 * 1.47, 6); // two, then a blank
    expect(formatRun(runOf(sun, "overall"), "overall")).toBe("−0.9");
    // In goal difference a blank would add 0, beating a negative fixture: it counts as the worst.
    const worst = blankValue(FDR_TEAMS, "overall");
    expect(worst).toBeCloseTo(0.7 * 1.47 - 1.47 * 1.3, 6); // SUN at ARS
    expect(runOf(sun, "overall", worst)).toBeCloseTo(runOf(sun, "overall") + worst, 6);
    expect(blankValue(FDR_TEAMS, "attack")).toBe(0);
    expect(formatRun(runOf(liv, "defence"), "defence")).toBe("0.89"); // expected clean sheets
  });

  it("never lets a blank lift a run in goal difference", () => {
    const team = (id: number, short: string, cells: ReturnType<typeof rated>[][]) => ({
      id,
      short_name: short,
      name: short,
      code: id,
      strength: { attack: 1, defence: 1, matches: 10 },
      totals: { overall: 0, attack: 0, defence: 0 },
      gameweeks: cells.map((fixtures, i) => ({ gameweek: i + 1, fixtures })),
    });
    const weak = () => rated("X", false, 0.8, 0.6); // GD below zero
    const plays = team(1, "AAA", [[weak()], [weak()], [weak()]]);
    const blanks = team(2, "BBB", [[weak()], [weak()], []]);
    expect(sortByRun([blanks, plays], "overall", "easiest").map((t) => t.short_name)).toEqual(["AAA", "BBB"]);
  });

  it("sorts by the run of the chosen mode, easiest or hardest first", () => {
    expect(order("overall")).toEqual(["ARS", "CHE", "LIV", "SUN"]);
    expect(order("attack")).toEqual(["ARS", "LIV", "CHE", "SUN"]);
    expect(order("defence")).toEqual(["CHE", "LIV", "ARS", "SUN"]);
    expect(order("overall", "hardest")).toEqual(["SUN", "LIV", "CHE", "ARS"]);
  });

  it("colours by rank among all fixtures: top 10% very easy, bottom 10% very hard", () => {
    const cuts = cutsFor(FDR_TEAMS, "attack");
    const xs = FDR_TEAMS.flatMap((t) => t.gameweeks.flatMap((c) => c.fixtures.map((f) => valueOf(f, "attack"))));
    expect(levelFor(Math.max(...xs), cuts)).toBe(1);
    expect(levelFor(Math.min(...xs) - 0.01, cuts)).toBe(5);
    expect(levelFor(0.95 * 1.47, cuts)).toBe(3); // between the 30th (0.9) and 70th (1.0) percentiles
    expect(cutsFor([], "attack")).toEqual([0, 0, 0, 0]);
  });

  it("explains a fixture with every number", () => {
    expect(describeFixture(rated("SUN", true, 1.4, 0.8))).toBe(
      "Home v SUN FC\nxG 2.06 · xG conceded 1.76\nGoal difference +0.29\nClean sheet 17%",
    );
  });
});
