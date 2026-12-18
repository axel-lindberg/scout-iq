import { loadPaths, savePaths } from "./pathStore";
import { addChain, ROOT, type PathTree } from "./pathTree";
import { draftFromLineup } from "./plan";

const POS: Record<number, string> = { 1: "GK", 2: "GK", 10: "DEF", 11: "DEF", 12: "DEF", 13: "DEF", 14: "DEF", 30: "FWD", 31: "FWD", 32: "FWD" };
const root = draftFromLineup(
  { starters: [1, 10, 11, 12, 13, 20, 21, 22, 23, 30, 31], bench: [2, 24, 14, 32], captain: 30, vice: 31 },
  (id) => POS[id] ?? "MID",
);
const SQUAD = [1, 2, 10, 11, 12, 13, 14, 20, 21, 22, 23, 24, 30, 31, 32];
const tree: PathTree = addChain({ root, nodes: [] }, ROOT, 5).tree;

beforeEach(() => {
  window.localStorage.clear();
});

describe("paths store", () => {
  it("gives the tree back for the same squad and gameweeks", () => {
    savePaths(SQUAD, [16, 17, 18, 19, 20], tree);
    expect(loadPaths([...SQUAD].reverse(), [16, 17, 18, 19, 20])).toEqual(tree);
    expect(loadPaths(SQUAD.slice(1).concat(99), [16, 17, 18, 19, 20])).toBeNull(); // another squad
  });

  it("starts over once a gameweek has finished, so cards don't shift a week on", () => {
    savePaths(SQUAD, [16, 17, 18, 19, 20], tree);
    expect(loadPaths(SQUAD, [17, 18, 19, 20, 21])).toBeNull();
  });

  it("drops cards beyond the last predicted gameweek", () => {
    savePaths(SQUAD, [36, 37, 38, 39, 40], tree);
    expect(loadPaths(SQUAD, [36, 37, 38])?.nodes.map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
  });
});
