/**
 * Everything the Paths page knows and can do, without markup: the tree (remembered per squad), its
 * layout and per-node points, the selected node and its pitch editor, and the tree actions.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PlayerOption } from "../../api/endpoints";
import { gradeCuts, gradeOf } from "../../lib/grade";
import { loadPaths, savePaths } from "../../lib/pathStore";
import {
  addChain,
  autoLineups,
  childrenOf,
  depthOf,
  draftOf,
  duplicate,
  editNode,
  layout,
  nodeOf,
  type NodeStats,
  type PathTree,
  removeNode,
  resetLineup,
  ROOT,
  treeStats,
} from "../../lib/pathTree";
import { bestLineup, type Draft, emptySlots, squadIds } from "../../lib/plan";
import { squadErrors } from "../../lib/squad";
import type { SavedTeam } from "../../lib/teamStore";
import { type DraftView, useDraftEditor } from "../team/useDraftEditor";

export interface PathInputs {
  team: SavedTeam;
  players: readonly PlayerOption[];
  gameweeks: readonly number[];
  /** The loaded squad's lineup: the root, and the first node's starting point. */
  rootDraft: Draft;
}

const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));

export function usePathTree({ team, players, gameweeks, rootDraft }: PathInputs) {
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const cutsByGw = useMemo(() => gameweeks.map((_, k) => gradeCuts(players.map((p) => p.expected_points[k] ?? 0))), [players, gameweeks]);
  const playerOf = useCallback((id: number) => byId.get(id), [byId]);
  const teamOf = useCallback((id: number) => byId.get(id)?.team ?? "", [byId]);
  const positionOf = (id: number) => byId.get(id)?.position ?? "MID";
  const priceOf = (id: number) => byId.get(id)?.price ?? 0;
  const xptsAt = (id: number, k: number) => byId.get(id)?.expected_points[k] ?? 0;
  /** Every automatic node plays its best XI: applied to every tree that goes into state. */
  const auto = (t: PathTree) => autoLineups(t, positionOf, xptsAt);
  /** A new tree: one full path from the root to the last gameweek. */
  const fresh = () => auto(addChain({ root: rootDraft, nodes: [] }, ROOT, gameweeks.length).tree);

  const [tree, setTreeRaw] = useState<PathTree>(() => {
    const saved = loadPaths(team.playerIds, gameweeks);
    return saved ? auto(saved) : fresh();
  });
  const setTree = (t: PathTree) => {
    setTreeRaw(auto(t));
  };
  const [selectedId, setSelectedId] = useState<string>(() => tree.nodes[0]?.id ?? ROOT);
  const [undo, setUndo] = useState<{ tree: PathTree; selected: string } | null>(null);

  useEffect(() => {
    savePaths(team.playerIds, gameweeks, tree);
  }, [team.playerIds, gameweeks, tree]);

  const stats = treeStats(tree, team.bank, team.freeTransfers, xptsAt, priceOf);
  const { placed, rows } = layout(tree);
  const isLeaf = (id: string) => childrenOf(tree, id).length === 0;

  /** Leaves are the paths, lettered top to bottom; each is compared with the best leaf as deep as it. */
  const leaves = placed.filter((p) => p.id !== ROOT && isLeaf(p.id));
  const pathName = new Map(leaves.map((p, i) => [p.id, `Path ${letter(i)}`]));
  /** Points behind the best path over the same gameweeks (0 = the best); null when all such paths tie. */
  const behindBest = (id: string): number | null => {
    const s = stats.get(id);
    if (!s) return null;
    const totals = leaves.filter((p) => p.col === s.gwIdx + 1).map((p) => stats.get(p.id)?.total ?? 0);
    const best = Math.max(...totals);
    return best - Math.min(...totals) < 0.05 ? null : best - s.total;
  };

  const problemOf = (id: string): string | null => {
    const d = draftOf(tree, id);
    const s = stats.get(id);
    if (!d || !s) return null;
    const empty = emptySlots(d);
    if (empty > 0) return empty === 1 ? "An empty slot" : `${String(empty)} empty slots`;
    if (s.state.bank < -1e-9) return `Over budget by £${(-s.state.bank).toFixed(1)}m`;
    return squadErrors(squadIds(d).flatMap((x) => byId.get(x) ?? []))[0] ?? null;
  };

  // The selected node and its editor (the hooks run for the root too; the root isn't editable).
  const sel = nodeOf(tree, selectedId);
  const selStats: NodeStats | undefined = sel ? stats.get(sel.id) : undefined;
  const draft = sel?.draft ?? tree.root;
  const gwIdx = selStats?.gwIdx ?? 0;
  const edit = (next: Draft) => {
    if (sel) setTree(editNode(tree, sel.id, next, positionOf));
    setUndo(null);
  };
  const editor = useDraftEditor(draft, edit, playerOf);
  const problem = sel ? problemOf(sel.id) : null;
  const ids = squadIds(draft);
  /** The best XI's points for the selected node, when its lineup was set by hand. */
  const bestPoints = (() => {
    if (!sel?.manual) return null;
    const best = bestLineup(ids, positionOf, (x) => xptsAt(x, gwIdx));
    if (!best) return null;
    const xi = best.starters.reduce((t, x) => t + xptsAt(x, gwIdx), 0);
    return xi + xptsAt(best.captain, gwIdx);
  })();

  const view: DraftView | null =
    sel && selStats
      ? {
          ...editor,
          draft,
          gw: gameweeks[gwIdx] ?? 0,
          gwIdx,
          gameweeks,
          players,
          ids,
          prevIds: squadIds(draftOf(tree, sel.parent) ?? tree.root),
          ts: selStats.state,
          playerOf,
          teamOf,
          gradeAt: (id: number, k = gwIdx) => {
            const cuts = cutsByGw[k];
            return cuts ? gradeOf(byId.get(id)?.expected_points[k] ?? 0, cuts) : null;
          },
        }
      : null;

  const select = (id: string) => {
    setSelectedId(id);
    editor.clear();
  };
  const canAddAfter = (id: string) => depthOf(tree, id) < gameweeks.length;
  /** A new path from `id` to the last gameweek; its first card is selected. */
  const addAfter = (id: string) => {
    if (!canAddAfter(id)) return;
    const { tree: t, ids: added } = addChain(tree, id, gameweeks.length - depthOf(tree, id));
    setTree(t);
    setUndo(null);
    if (added[0]) select(added[0]);
  };
  const duplicateNode = (id: string) => {
    const { tree: t, id: copy } = duplicate(tree, id);
    if (!copy) return;
    setTree(t);
    setUndo(null);
    select(copy);
  };
  const deleteNode = (id: string) => {
    const n = nodeOf(tree, id);
    if (!n) return;
    setUndo({ tree, selected: id });
    setTree(removeNode(tree, id));
    select(n.parent);
  };
  const undoDelete = () => {
    if (!undo) return;
    setTree(undo.tree);
    select(undo.selected);
    setUndo(null);
  };
  const startOver = () => {
    setUndo({ tree, selected: selectedId });
    const t = fresh();
    setTree(t);
    select(t.nodes[0]?.id ?? ROOT);
  };
  /** Back to the best XI for the selected card (it follows transfers again). */
  const optimise = () => {
    if (!sel) return;
    setTree(resetLineup(tree, sel.id));
    editor.clear();
  };

  return {
    team,
    gameweeks,
    tree,
    stats,
    placed,
    rows,
    isLeaf,
    pathName,
    behindBest,
    problemOf,
    playerOf,
    selectedId,
    sel,
    selStats,
    view,
    problem,
    bestPoints,
    manual: Boolean(sel?.manual),
    canAddAfter,
    select,
    addAfter,
    duplicateNode,
    deleteNode,
    undo: undo ? undoDelete : null,
    startOver,
    optimise,
  };
}

export type PathsModel = ReturnType<typeof usePathTree>;
