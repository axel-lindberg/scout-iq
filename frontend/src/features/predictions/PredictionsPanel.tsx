/**
 * The Predictions page body: a ranked list (top 20, or every player matching a search) on the left;
 * the chosen player opens in a large card on the right, or under its row on phones.
 */
import { useRef, useState } from "react";
import { SearchBox } from "../../components/ui/SearchBox";
import { SectionHead } from "../../components/ui/SectionHead";
import { ComparePanel } from "../compare/ComparePanel";
import { useFixtureTags, useTeamCodes } from "./data";
import { Filters } from "./Filters";
import { HORIZON } from "./filterValues";
import { PlayerDetail } from "./PlayerDetail";
import { PlayerRow } from "./PlayerRow";
import { usePlayerSearch } from "./search";
import { MAX_COMPARE, usePredictionsState } from "./usePredictionsState";

const NOTE = `xPts = expected points × chance of playing. Typical error is about 1.9 points per player per match, so treat small differences as ties. Later gameweeks are less certain: they use today's form and only change the opponent and venue. A double adds both fixtures; a blank is 0.`;

function Message({ children, alert = false }: { children: React.ReactNode; alert?: boolean }) {
  return (
    <p role={alert ? "alert" : undefined} className={`py-20 text-center text-[15px] ${alert ? "text-bad" : "text-muted"}`}>
      {children}
    </p>
  );
}

export function PredictionsPanel() {
  const s = usePredictionsState();
  const fixtureTags = useFixtureTags();
  const teamCode = useTeamCodes();
  const compareButton = useRef<HTMLButtonElement>(null);
  // The player in the side card (wide screens): the first one until another is picked. On phones
  // the detail opens under a row once it's tapped, and a second tap closes it.
  const [cardName, setCardName] = useState<string | null>(null);
  const [openName, setOpenName] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const search = usePlayerSearch(query, s.filters);
  const players = search.hits ? search.hits.players : s.players;
  // Search hits carry /api/players' gameweeks, so they keep their fixtures even if predictions fail.
  const sv = search.hits && search.gameweeks.length > 0 ? { ...s, gameweeks: search.gameweeks } : s;
  const activeIndex = Math.max(0, players.findIndex((p) => p.full_name === cardName));
  const active = players[activeIndex];

  const count = search.hits
    ? `${search.hits.total} ${search.hits.total === 1 ? "match" : "matches"}${search.hits.total > search.hits.players.length ? `, top ${search.hits.players.length} shown` : ""}`
    : s.data
      ? `Gameweek ${s.data.gameweek} · ${s.players.length} players`
      : undefined;

  const list = (
    <div className={`grid items-start gap-10 transition-opacity duration-300 lg:grid-cols-[minmax(0,1fr)_460px] ${s.isPlaceholderData && !search.hits ? "opacity-50" : ""}`}>
      <ol aria-label={`Players ranked by expected points ${s.filters.rankBy === "horizon" ? `over the next ${HORIZON} gameweeks` : "for the next gameweek"}`} className="-mx-3 flex flex-col">
        {players.map((p, i) => (
          <li key={`${p.full_name}-${p.team}`} className="border-b border-divider py-1 last:border-0">
            <PlayerRow
              p={p}
              rank={i + 1}
              s={sv}
              active={i === activeIndex}
              open={p.full_name === openName}
              fixtureTags={fixtureTags}
              teamCode={teamCode}
              onShow={() => {
                setCardName(p.full_name);
                setOpenName(openName === p.full_name ? null : p.full_name);
              }}
            />
            {p.full_name === openName && (
              <div className="px-3 pt-2 pb-4 lg:hidden">
                <PlayerDetail p={p} rank={i + 1} s={sv} fixtureTags={fixtureTags} teamCode={teamCode} />
              </div>
            )}
          </li>
        ))}
      </ol>
      <aside aria-label="Selected player" className="hidden lg:sticky lg:top-6 lg:block">
        {active && <PlayerDetail p={active} rank={activeIndex + 1} s={sv} fixtureTags={fixtureTags} teamCode={teamCode} />}
      </aside>
    </div>
  );

  let body: React.ReactNode;
  if (search.searching) {
    if (search.hits === null)
      body = search.error ? <Message alert>Couldn't search players: {search.error.message}</Message> : <Message>Searching…</Message>;
    else body = players.length === 0 ? <Message>No players match “{query.trim()}” with these filters.</Message> : list;
  } else if (s.isPending) body = <Message>Loading predictions…</Message>;
  else if (s.error)
    body = (
      <Message alert>
        Couldn't load predictions: {s.error.message}{" "}
        <button type="button" className="ui-btn-2 ml-3" onClick={() => void s.refetch()}>
          Retry
        </button>
      </Message>
    );
  else if (s.players.length === 0) body = <Message>No players match these filters.</Message>;
  else body = list;

  return (
    <section aria-labelledby="pred-h">
      <SectionHead title="Expected points" id="pred-h" count={count}>
        {s.selected.length > 0 && (
          <button type="button" className="ui-caption hover:text-ink" onClick={s.clearSelection}>
            Clear {s.selected.length}
          </button>
        )}
        <button ref={compareButton} type="button" className="ui-btn" disabled={!s.canCompare} onClick={s.openCompare}>
          {s.canCompare ? `Compare ${s.selected.length}` : "Compare"}
        </button>
      </SectionHead>
      <div className="flex flex-col gap-3 py-6">
        <SearchBox label="Search players" value={query} onChange={setQuery} className="w-full sm:w-[300px]" />
        <Filters s={s} />
      </div>
      <p className="sr-only" aria-live="polite">
        {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
      </p>
      {s.comparing && (
        <div className="ui-card mb-8 p-5 sm:p-6">
          <ComparePanel
            names={s.comparing}
            onClose={() => {
              s.closeCompare();
              compareButton.current?.focus();
            }}
          />
        </div>
      )}
      {body}
      <p className="ui-caption mt-8 max-w-[80ch] leading-[1.6] font-normal">{NOTE}</p>
    </section>
  );
}
