/**
 * The Paths tree, remembered in localStorage for the squad and first gameweek it was built from.
 * A card's gameweek is its depth, so a tree from before a gameweek finished would shift every card a
 * week on: a different squad (another team, or edited by hand) or first gameweek starts a new tree.
 * Cards beyond the last predicted gameweek (the horizon shrinks at the end of a season) are dropped.
 */
import { depthOf, isPathTree, type PathTree, removeNode } from "./pathTree";

const KEY = "scout-iq.paths";

interface Stored {
  squad: number[];
  firstGw: number;
  tree: PathTree;
}

const squadKey = (ids: readonly number[]) => [...ids].sort((a, b) => a - b).join(",");

export function loadPaths(squad: readonly number[], gameweeks: readonly number[]): PathTree | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v !== "object" || v === null) return null;
    const s = v as Partial<Stored>;
    if (!Array.isArray(s.squad) || squadKey(s.squad) !== squadKey(squad) || s.firstGw !== gameweeks[0] || !isPathTree(s.tree))
      return null;
    const tree = s.tree;
    const tooDeep = tree.nodes.filter((n) => depthOf(tree, n.id) > gameweeks.length);
    return tooDeep.reduce((t, n) => removeNode(t, n.id), tree);
  } catch {
    return null;
  }
}

export function savePaths(squad: readonly number[], gameweeks: readonly number[], tree: PathTree) {
  const firstGw = gameweeks[0];
  if (firstGw === undefined) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ squad: [...squad], firstGw, tree } satisfies Stored));
  } catch {
    /* still works, just isn't remembered */
  }
}

/** Forget the tree (signing out or deleting the account: nothing of the user's stays in this browser). */
export function clearPaths() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}
