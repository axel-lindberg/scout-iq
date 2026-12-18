import {
  addChild,
  depthOf,
  duplicate,
  editNode,
  isPathTree,
  layout,
  newId,
  pathTo,
  type PathTree,
  removeNode,
  ROOT,
  treeStats,
} from "./pathTree";
import { draftFromLineup, fillAt, removeAt, squadIds } from "./plan";

// GK 1-2, DEF 10-14 (+60), MID 20-24 (+50, 51), FWD 30-32. XI 4-4-2 with 2, 24, 14, 32 on the bench.
const POS: Record<number, string> = {};
for (const id of [1, 2]) POS[id] = "GK";
for (const id of [10, 11, 12, 13, 14, 60]) POS[id] = "DEF";
for (const id of [20, 21, 22, 23, 24, 50, 51]) POS[id] = "MID";
for (const id of [30, 31, 32]) POS[id] = "FWD";
const pos = (id: number) => POS[id] ?? "MID";
const root = draftFromLineup({ starters: [1, 10, 11, 12, 13, 20, 21, 22, 23, 30, 31], bench: [2, 24, 14, 32], captain: 30, vice: 31 }, pos);
const price = (id: number) => (id === 50 ? 8.0 : 5.0);
/** Everyone scores 2 a gameweek, 50 scores 6, and 30 (the captain) 5. */
const xpts = (id: number) => (id === 50 ? 6 : id === 30 ? 5 : 2);

/** Sell 23 (xi slot 8) and buy `id` in his place. */
const swapMid = (t: PathTree, node: string, id: number) => {
  const d = t.nodes.find((n) => n.id === node)?.draft ?? root;
  return editNode(t, node, fillAt(removeAt(d, { part: "xi", index: 8 }), { part: "xi", index: 8 }, id), pos);
};

describe("path tree", () => {
  // root -> a (GW1) -> b (GW2); root -> c (GW1, an alternative)
  let t: PathTree = { root, nodes: [] };
  t = addChild(t, ROOT, "a");
  t = addChild(t, "a", "b");
  t = addChild(t, ROOT, "c");

  it("lays leaves out one row each, a parent on its first child's row", () => {
    expect(layout(t)).toEqual({
      placed: [
        { id: ROOT, col: 0, row: 0 },
        { id: "a", col: 1, row: 0 },
        { id: "b", col: 2, row: 0 },
        { id: "c", col: 1, row: 1 },
      ],
      rows: 2,
    });
    expect(depthOf(t, "b")).toBe(2);
    expect(pathTo(t, "b").map((n) => n.id)).toEqual(["a", "b"]);
    expect(newId(t)).toBe("n4");
  });

  it("carries a squad change into the nodes below, each keeping its own transfers", () => {
    // b buys 51 for 22; then a buys 50 for 23: b should hold both 50 and 51.
    let x = editNode(t, "b", fillAt(removeAt(root, { part: "xi", index: 7 }), { part: "xi", index: 7 }, 51), pos);
    x = swapMid(x, "a", 50);
    const ids = (id: string) => squadIds(x.nodes.find((n) => n.id === id)?.draft ?? root);
    expect(ids("a")).toContain(50);
    expect(ids("b")).toEqual(expect.arrayContaining([50, 51]));
    expect(ids("b")).not.toContain(22);
    expect(ids("c")).toEqual(squadIds(root)); // another branch: untouched
  });

  it("counts points, hits and free-transfer roll-over along each path, and sums the total", () => {
    const x = swapMid(t, "a", 50); // GW1: one transfer with one free
    const s = treeStats(x, 1.0, 1, xpts, price);
    // XI: 10 x 2 + 5 (captain) + 5 again = 30; with 50 for 23: +4.
    expect(s.get("a")).toMatchObject({ gwIdx: 0, points: 34, total: 34, outs: [23], ins: [50] });
    expect(s.get("a")?.state).toMatchObject({ made: 1, free: 1, freeLeft: 0, hits: 0, bank: -2.0 });
    expect(s.get("b")).toMatchObject({ gwIdx: 1, points: 34, total: 68, outs: [], ins: [] });
    expect(s.get("b")?.state.free).toBe(1); // 0 left + 1
    expect(s.get("c")).toMatchObject({ points: 30, total: 30 });
    expect(s.get("c")?.state.free).toBe(1);

    const hit = treeStats(x, 5.0, 0, xpts, price).get("a");
    expect(hit).toMatchObject({ points: 30, total: 30 }); // 34 − 4
  });

  it("duplicates a node as its next sibling and removes a node with everything below it", () => {
    const d = duplicate(t, "a", "a2");
    expect(d.nodes.map((n) => [n.id, n.parent])).toEqual([
      ["a", ROOT],
      ["a2", ROOT],
      ["b", "a"],
      ["c", ROOT],
    ]);
    expect(layout(d).placed.find((p) => p.id === "a2")).toEqual({ id: "a2", col: 1, row: 1 });
    expect(removeNode(t, "a").nodes.map((n) => n.id)).toEqual(["c"]);
    expect(removeNode(t, ROOT)).toBe(t);
  });

  it("accepts only well-formed stored trees", () => {
    expect(isPathTree(JSON.parse(JSON.stringify(t)))).toBe(true);
    expect(isPathTree({ root, nodes: [{ id: "b", parent: "a", draft: root }] })).toBe(false); // orphan
    expect(isPathTree({ root: { ...root, xi: [] }, nodes: [] })).toBe(false);
    expect(isPathTree(null)).toBe(false);
  });
});
