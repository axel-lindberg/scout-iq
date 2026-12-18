/**
 * The Paths tree, remembered in localStorage for the squad it was built from. A different squad
 * (another team loaded, or the squad edited by hand) starts a new tree.
 */
import { isPathTree, type PathTree } from "./pathTree";

const KEY = "scout-iq.paths";

interface Stored {
  squad: number[];
  tree: PathTree;
}

const squadKey = (ids: readonly number[]) => [...ids].sort((a, b) => a - b).join(",");

export function loadPaths(squad: readonly number[]): PathTree | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v !== "object" || v === null) return null;
    const s = v as Partial<Stored>;
    if (!Array.isArray(s.squad) || squadKey(s.squad) !== squadKey(squad) || !isPathTree(s.tree)) return null;
    return s.tree;
  } catch {
    return null;
  }
}

export function savePaths(squad: readonly number[], tree: PathTree) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ squad: [...squad], tree } satisfies Stored));
  } catch {
    /* still works, just isn't remembered */
  }
}
