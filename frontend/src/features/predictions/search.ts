/**
 * Name search over every player. The predictions endpoint only returns a top 30, so a search
 * uses the existing `/api/players` list (every player, chance-adjusted xPts per gameweek) and
 * filters it in the browser with the same position / price / team / rank settings.
 *
 * That list has no chance-of-playing percentage or news, so hits that aren't fit are marked
 * `approximate` and the detail view fetches the exact figures (`/api/compare`) for one player.
 */
import { useMemo } from "react";
import type { Player, PlayerOption } from "../../api/endpoints";
import { useFixtures, usePlayers } from "../../api/queries";
import { TOP_N, type FilterValues } from "./filterValues";

const approximate = new WeakSet<Player>();

/** True when the player came from a search and its chance of playing is only fit / doubtful / out. */
export const isApproximate = (p: Player): boolean => approximate.has(p);

/** Lower case without accents, so "odegaard" finds "Ødegaard" and "gross" finds "Groß". */
export function fold(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/[æÆ]/g, "ae")
    .toLowerCase()
    .trim();
}

function toPlayer(o: PlayerOption, gameweeks: readonly number[]): Player {
  const chance = o.availability === "fit" ? 100 : o.availability === "out" ? 0 : 50;
  const p: Player = {
    name: o.name,
    full_name: o.full_name,
    team: o.team,
    position: o.position,
    price: o.price,
    fixtures: o.fixtures[0] ?? "",
    expected_points: o.expected_points[0] ?? 0,
    expected_points_adjusted: o.expected_points[0] ?? 0,
    expected_points_horizon_adjusted: o.expected_points_horizon_adjusted,
    chance_of_playing: chance,
    status: o.status,
    news: null,
    gameweeks: gameweeks.map((gw, k) => ({
      gameweek: gw,
      fixtures: o.fixtures[k] ?? "",
      expected_points: o.expected_points[k] ?? 0,
      expected_points_adjusted: o.expected_points[k] ?? 0,
    })),
  };
  if (o.availability !== "fit") approximate.add(p);
  return p;
}

/**
 * The team filter as the backend applies it (`tools.get_predictions`): the exact short name, or any
 * part of the full club name ("Arsenal", "United"). `names` maps short name -> full name.
 */
export function teamMatches(short: string, filter: string, names: ReadonlyMap<string, string>): boolean {
  const t = filter.trim().toLowerCase();
  return !t || short.toLowerCase() === t || (names.get(short)?.toLowerCase().includes(t) ?? false);
}

export function matches(o: Pick<PlayerOption, "name" | "full_name">, query: string): boolean {
  const q = fold(query);
  return fold(o.name).includes(q) || fold(o.full_name).includes(q);
}

/** Players whose name matches `query`, ranked like the table; null when there is no query. */
export function usePlayerSearch(query: string, filters: FilterValues, maxHits = TOP_N) {
  const { data, isPending, error } = usePlayers(true);
  const clubs = useFixtures().data?.teams;
  const names = useMemo(() => new Map((clubs ?? []).map((t) => [t.short_name, t.name])), [clubs]);
  const hits = useMemo(() => {
    if (query.trim().length < 2 || !data) return null;
    const price = Number(filters.maxPrice);
    const found = data.players
      .filter((o) => matches(o, query))
      .filter((o) => !filters.position || o.position === filters.position)
      .filter((o) => !(filters.maxPrice.trim() && Number.isFinite(price) && price > 0) || o.price <= price)
      .filter((o) => teamMatches(o.team, filters.team, names))
      .sort((a, b) =>
        filters.rankBy === "horizon"
          ? b.expected_points_horizon_adjusted - a.expected_points_horizon_adjusted
          : (b.expected_points[0] ?? 0) - (a.expected_points[0] ?? 0),
      );
    return { total: found.length, players: found.slice(0, maxHits).map((o) => toPlayer(o, data.gameweeks)) };
  }, [data, query, filters, maxHits, names]);
  return { hits, gameweeks: data?.gameweeks ?? [], searching: query.trim().length >= 2, isPending, error };
}
