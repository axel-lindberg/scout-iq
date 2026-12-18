/**
 * Transfer paths as a tree: the root is the squad as loaded (before the next gameweek, no changes),
 * each other node is one gameweek's team (squad, lineup, armband) planned on top of its parent's.
 * A node's depth is its gameweek (1 = the next one), so a path from the root to a leaf is one plan
 * and siblings are alternatives for the same gameweek.
 *
 * Transfers are counted against the parent, with FPL's free-transfer roll-over along the path.
 * Changing a node's squad carries into its descendants: each keeps its own transfers on top.
 * A node plays its squad's best XI for its gameweek unless its lineup was set by hand (`manual`);
 * a squad change makes the node, and every node below whose squad changed, automatic again.
 */
import {
  bestLineup,
  carryOnto,
  type Draft,
  draftFromLineup,
  emptySlots,
  type GwState,
  lineupPoints,
  planStates,
  sameDraft,
  squadIds,
} from "./plan";

export const ROOT = "root";

export interface PathNode {
  id: string;
  parent: string;
  draft: Draft;
  /** The lineup was set by hand: keep it instead of the best XI. */
  manual?: boolean;
}
export interface PathTree {
  root: Draft;
  /** In creation order; siblings are ordered as they appear here. */
  nodes: PathNode[];
}

export const childrenOf = (t: PathTree, id: string): PathNode[] => t.nodes.filter((n) => n.parent === id);
export const nodeOf = (t: PathTree, id: string): PathNode | undefined => t.nodes.find((n) => n.id === id);
export const draftOf = (t: PathTree, id: string): Draft | undefined => (id === ROOT ? t.root : nodeOf(t, id)?.draft);

/** The nodes from the first gameweek down to `id` (empty for the root). */
export function pathTo(t: PathTree, id: string): PathNode[] {
  const out: PathNode[] = [];
  let n = nodeOf(t, id);
  while (n) {
    out.unshift(n);
    n = nodeOf(t, n.parent);
  }
  return out;
}

export const depthOf = (t: PathTree, id: string): number => pathTo(t, id).length;

/** Unused ids n1, n2, ... in order. */
function idMaker(t: PathTree): () => string {
  const used = new Set(t.nodes.map((n) => n.id));
  let k = 0;
  return () => {
    do k += 1;
    while (used.has(`n${String(k)}`));
    used.add(`n${String(k)}`);
    return `n${String(k)}`;
  };
}

/**
 * `count` new nodes in a chain under `parent`, one per gameweek, each a copy of the parent's squad
 * (automatic lineups). Returns the tree and the new ids, first gameweek first.
 */
export function addChain(t: PathTree, parent: string, count: number): { tree: PathTree; ids: string[] } {
  const draft = draftOf(t, parent);
  if (!draft || count < 1) return { tree: t, ids: [] };
  const next = idMaker(t);
  const ids: string[] = [];
  const nodes = [...t.nodes];
  let up = parent;
  for (let i = 0; i < count; i++) {
    const id = next();
    nodes.push({ id, parent: up, draft });
    ids.push(id);
    up = id;
  }
  return { tree: { ...t, nodes }, ids };
}

/** The nodes below `id` (not `id` itself), in tree order. */
function descendants(t: PathTree, id: string): Set<string> {
  const out = new Set<string>();
  for (const n of t.nodes) if (n.parent === id || out.has(n.parent)) out.add(n.id);
  return out;
}

/**
 * A copy of node `id` and everything below it, placed right after that subtree: another option for
 * that gameweek and the ones after. Returns the tree and the copy's id.
 */
export function duplicate(t: PathTree, id: string): { tree: PathTree; id: string | null } {
  const n = nodeOf(t, id);
  if (!n) return { tree: t, id: null };
  const below = descendants(t, id);
  const next = idMaker(t);
  const rename = new Map<string, string>([[id, next()]]);
  for (const d of below) rename.set(d, next());
  const copies = t.nodes
    .filter((m) => m.id === id || below.has(m.id))
    .map((m) => ({ ...m, id: rename.get(m.id) ?? m.id, parent: rename.get(m.parent) ?? m.parent }));
  const last = t.nodes.reduce((k, m, i) => (m.id === id || below.has(m.id) ? i : k), 0);
  const nodes = [...t.nodes];
  nodes.splice(last + 1, 0, ...copies);
  return { tree: { ...t, nodes }, id: rename.get(id) ?? null };
}

/** Remove node `id` and everything planned on top of it. */
export function removeNode(t: PathTree, id: string): PathTree {
  if (id === ROOT) return t;
  const gone = descendants(t, id).add(id);
  return { ...t, nodes: t.nodes.filter((n) => !gone.has(n.id)) };
}

const sameSquad = (a: Draft, b: Draft) => {
  const x = squadIds(a).sort((m, n) => m - n);
  const y = squadIds(b).sort((m, n) => m - n);
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

/**
 * Put in `next` as node `id`'s team. The same squad in another order is a lineup set by hand. A
 * squad change carries into every node below and makes each node whose squad changed automatic.
 */
export function editNode(t: PathTree, id: string, next: Draft, positionOf: (id: number) => string): PathTree {
  const old = nodeOf(t, id);
  if (!old) return t;
  if (sameSquad(old.draft, next)) return { ...t, nodes: t.nodes.map((n) => (n.id === id ? { ...n, draft: next, manual: true } : n)) };
  const changed = new Map<string, { before: Draft; after: Draft }>([[id, { before: old.draft, after: next }]]);
  // Parents come before their children in `nodes`, so one pass in order reaches every descendant.
  const nodes = t.nodes.map((n) => {
    const own = changed.get(n.id);
    if (own) return { ...n, draft: own.after, manual: false };
    const up = changed.get(n.parent);
    if (!up) return n;
    const after = carryOnto(up.before, n.draft, up.after, positionOf);
    if (sameSquad(n.draft, after)) return n;
    changed.set(n.id, { before: n.draft, after });
    return { ...n, draft: after, manual: false };
  });
  return { ...t, nodes };
}

/** Go back to the best XI for node `id`. */
export const resetLineup = (t: PathTree, id: string): PathTree => ({
  ...t,
  nodes: t.nodes.map((n) => (n.id === id ? { ...n, manual: false } : n)),
});

/**
 * Give every automatic node with a full squad its best XI for its gameweek (depth − 1). Returns the
 * same tree object when nothing changes.
 */
export function autoLineups(
  t: PathTree,
  positionOf: (id: number) => string,
  xptsAt: (id: number, gwIdx: number) => number,
): PathTree {
  const nodes = t.nodes.map((n) => {
    if (n.manual || emptySlots(n.draft) > 0) return n;
    const k = depthOf(t, n.id) - 1;
    const best = bestLineup(squadIds(n.draft), positionOf, (x) => xptsAt(x, k));
    if (!best) return n;
    const draft = draftFromLineup(best, positionOf);
    return sameDraft(draft, n.draft) ? n : { ...n, draft };
  });
  return nodes.some((n, i) => n !== t.nodes[i]) ? { ...t, nodes } : t;
}

export interface Placed {
  id: string;
  /** Column = depth (0 = the root). */
  col: number;
  row: number;
}

/** Grid positions: each leaf gets its own row, a parent sits on its first child's row. */
export function layout(t: PathTree): { placed: Placed[]; rows: number } {
  const placed: Placed[] = [];
  let next = 0;
  const visit = (id: string, col: number): number => {
    const kids = childrenOf(t, id);
    const at = placed.length;
    placed.push({ id, col, row: 0 });
    let row = next;
    if (kids.length === 0) next += 1;
    else kids.forEach((c, i) => {
      const r = visit(c.id, col + 1);
      if (i === 0) row = r;
    });
    const p = placed[at];
    if (p) p.row = row;
    return row;
  };
  visit(ROOT, 0);
  return { placed, rows: Math.max(1, next) };
}

export interface NodeStats {
  /** Gameweek index (0 = the next gameweek). */
  gwIdx: number;
  /** Lineup points this gameweek (captain twice) minus this gameweek's hits. */
  points: number;
  /** Points summed along the path from the first gameweek to this node, hits included. */
  total: number;
  state: GwState;
  /** Players sold / bought compared with the parent. */
  outs: number[];
  ins: number[];
}

/** Points, transfers, free transfers, hits and bank for every node (not the root). */
export function treeStats(
  t: PathTree,
  bank: number,
  freeTransfers: number,
  xptsAt: (id: number, gwIdx: number) => number,
  priceOf: (id: number) => number,
): Map<string, NodeStats> {
  const original = squadIds(t.root);
  const out = new Map<string, NodeStats>();
  for (const n of t.nodes) {
    const path = pathTo(t, n.id);
    const states = planStates(
      original,
      bank,
      freeTransfers,
      path.map((p) => squadIds(p.draft)),
      [],
      priceOf,
    );
    const k = path.length - 1;
    const state = states[k];
    if (!state) continue;
    const parentIds = squadIds(draftOf(t, n.parent) ?? t.root);
    const ids = squadIds(n.draft);
    const points = lineupPoints(n.draft, (x) => xptsAt(x, k)) - state.hits;
    const up = out.get(n.parent);
    out.set(n.id, {
      gwIdx: k,
      points,
      total: (up?.total ?? 0) + points,
      state,
      outs: parentIds.filter((x) => !ids.includes(x)),
      ins: ids.filter((x) => !parentIds.includes(x)),
    });
  }
  return out;
}

const isSlot = (v: unknown): boolean => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as { id?: unknown; position?: unknown };
  return (s.id === null || Number.isInteger(s.id)) && typeof s.position === "string";
};

export function isDraft(v: unknown): v is Draft {
  if (typeof v !== "object" || v === null) return false;
  const d = v as Partial<Draft>;
  return (
    Array.isArray(d.xi) &&
    d.xi.length === 11 &&
    d.xi.every(isSlot) &&
    Array.isArray(d.bench) &&
    d.bench.length === 4 &&
    d.bench.every(isSlot) &&
    Number.isInteger(d.captain) &&
    Number.isInteger(d.vice)
  );
}

/** A stored tree is used only if every node is well formed and has a parent before it. */
export function isPathTree(v: unknown): v is PathTree {
  if (typeof v !== "object" || v === null) return false;
  const t = v as Partial<PathTree>;
  if (!isDraft(t.root) || !Array.isArray(t.nodes)) return false;
  const seen = new Set([ROOT]);
  for (const n of t.nodes as unknown[]) {
    if (typeof n !== "object" || n === null) return false;
    const x = n as Partial<PathNode>;
    if (typeof x.id !== "string" || typeof x.parent !== "string" || seen.has(x.id) || !seen.has(x.parent) || !isDraft(x.draft))
      return false;
    if (x.manual !== undefined && typeof x.manual !== "boolean") return false;
    seen.add(x.id);
  }
  return true;
}
