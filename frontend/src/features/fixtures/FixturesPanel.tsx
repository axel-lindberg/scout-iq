/**
 * The Fixtures page: one row per team, its run total for the mode (goal difference, xG or clean
 * sheets) with a bar, then each gameweek as a pill coloured by how it ranks against every fixture;
 * doubles stack, blanks are dashed. Teams, mode, sort and "Show values" sit above.
 */
import { useState } from "react";
import { Badge } from "../../components/Badge";
import { SectionHead } from "../../components/ui/SectionHead";
import { formatRun, RUN_LABEL, runOf } from "../../lib/fixtureValues";
import { Blank, Controls, FixturePill, Legend, PageHead, States } from "./parts";
import { TeamPicker } from "./TeamPicker";
import { matchCount, useFixturesView } from "./useFixturesView";

export function FixturesPanel() {
  const v = useFixturesView();
  const [values, setValues] = useState(false);
  const runs = v.teams.map((t) => runOf(t, v.view.mode, v.blank));
  const lo = Math.min(...runs, 0);
  const hi = Math.max(...runs, lo + 1e-9);
  const n = v.gameweeks.length;
  return (
    <div className="pt-1 pb-24 sm:pt-3">
      <PageHead v={v} />
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {v.teams.length > 0 && <TeamPicker v={v} />}
          <Controls v={v} values={{ on: values, set: setValues }} />
        </div>
        <Legend />
      </div>
      <States v={v} />
      {v.teams.length > 0 && (
        <section aria-labelledby="fx-h">
          <SectionHead id="fx-h" title="Fixture difficulty" count={`${String(v.rows.length)} ${v.rows.length === 1 ? "team" : "teams"}`} />
          <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <table className="ui-table w-full min-w-[720px]">
              <caption className="sr-only">
                Fixtures by {RUN_LABEL[v.view.mode].head.toLowerCase()}, {v.view.order} run first.
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="text-left">
                    Team
                  </th>
                  <th scope="col" className="w-[150px] text-left" title={RUN_LABEL[v.view.mode].hint}>
                    {RUN_LABEL[v.view.mode].head}
                  </th>
                  {v.gameweeks.map((gw) => (
                    <th key={gw} scope="col" className="text-center">
                      GW{gw}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {v.rows.map((t) => {
                  const m = matchCount(t);
                  const total = runOf(t, v.view.mode, v.blank);
                  return (
                    <tr key={t.id}>
                      <th scope="row" className="text-left">
                        <span className="flex items-center gap-3">
                          <Badge teamCode={t.code} size={30} />
                          <span>
                            <span className="block text-[15px] font-semibold tracking-[-0.01em]">{t.name}</span>
                            <span className="block text-[12px] font-normal text-muted">{t.short_name}</span>
                          </span>
                        </span>
                      </th>
                      <td>
                        <span className="ui-num block text-[17px] font-semibold">{formatRun(total, v.view.mode)}</span>
                        <span className="mt-1 block h-1 w-[110px] overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                          <span className="block h-full rounded-full bg-accent" style={{ width: `${String(8 + (92 * (total - lo)) / (hi - lo))}%` }} />
                        </span>
                        {m !== n && (
                          <span className="mt-1 block text-[11px] text-muted">
                            {m} {m === 1 ? "match" : "matches"}
                          </span>
                        )}
                      </td>
                      {t.gameweeks.map((cell) => (
                        <td key={cell.gameweek} className="min-w-[88px] px-1">
                          {cell.fixtures.length === 0 ? (
                            <Blank />
                          ) : (
                            <span className="flex flex-col gap-1">
                              {cell.fixtures.map((f) => (
                                <FixturePill key={`${f.opponent}${f.kickoff_time}`} f={f} mode={v.view.mode} cuts={v.cuts} showValue={values} />
                              ))}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ui-caption mt-4 font-normal">
            Overall = projected goal difference (xG − xG conceded), Attack = xG, Defence = clean-sheet chance. Runs add the gameweeks up: a
            double counts twice; a blank adds nothing (in Overall it counts as the worst fixture shown). Colours rank each fixture against all of them. Hover a fixture for every number.
          </p>
        </section>
      )}
    </div>
  );
}
