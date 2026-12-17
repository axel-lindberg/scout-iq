import { screen, waitFor, within } from "@testing-library/react";
import { json, mockApi } from "../../test/mockApi";
import { comparison, PLAYERS, predictions, status } from "../../test/fixtures";
import { renderApp } from "../../test/render";

const box = (name: string) => screen.getByRole("checkbox", { name: `Select ${name} to compare` });

describe("compare", () => {
  it("needs 2 players, compares by full name, with a chart and one head-to-head table", async () => {
    const [haaland, saka] = PLAYERS as [(typeof PLAYERS)[0], (typeof PLAYERS)[0]];
    const api = mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": predictions(),
      "GET /api/compare": comparison([haaland, saka]),
    });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });

    const button = screen.getByRole("button", { name: "Compare" });
    expect(button).toBeDisabled();
    await user.click(box("Haaland"));
    expect(button).toBeDisabled();
    await user.click(box("Saka"));
    expect(screen.getByRole("button", { name: "Compare 2" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Compare 2" }));

    const panel = await screen.findByRole("region", { name: "Comparison" });
    await waitFor(() => {
      expect(within(panel).getAllByRole("article")).toHaveLength(2);
    });
    expect(api.callsTo("/api/compare")[0]?.url.searchParams.getAll("names")).toEqual(["Erling Haaland", "Bukayo Saka"]);

    expect(api.callsTo("/api/compare")[0]?.url.searchParams.get("horizon")).toBe("5"); // per-GW for the chart

    expect(screen.getByRole("heading", { name: "Comparison" })).toHaveFocus();
    const sakaHead = within(panel).getByRole("article", { name: "Saka" });
    expect(sakaHead).toHaveTextContent("ARS · £10.2m");
    expect(sakaHead).toHaveTextContent("75% · doubtful");
    // One table, a column per player; the best value in a row is marked.
    const row = (label: string) => within(within(panel).getByRole("rowheader", { name: label }).closest("tr") as HTMLElement);
    expect(row("Next GW").getAllByRole("cell").map((c) => c.textContent)).toEqual(["7.1 (best)", "4.5"]);
    expect(row("Form").getAllByRole("cell").map((c) => c.textContent)).toEqual(["6.4", "6.4"]); // a tie: no mark
    expect(within(panel).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Next GW", "Next 5 GWs", "Per £m", "Form", "Minutes"]);
    // The chart: a line per player.
    expect(within(panel).getByRole("group", { name: "Expected points per gameweek: Haaland, Saka" })).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Close comparison" }));
    expect(screen.queryByRole("region", { name: "Comparison" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Compare 2" })).toHaveFocus();
  });

  it("shows names the backend found ambiguous or couldn't find", async () => {
    const [haaland] = PLAYERS as [(typeof PLAYERS)[0]];
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": predictions(),
      "GET /api/compare": comparison([haaland], {
        ambiguous: { Gabriel: ["Gabriel (ARS, DEF, £6.1m)", "Gabriel Martinelli (ARS, MID, £7.0m)"] },
        not_found: ["Cole Palmer"],
      }),
    });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.click(box("Haaland"));
    await user.click(box("Gabriel"));
    await user.click(box("Palmer"));
    await user.click(screen.getByRole("button", { name: "Compare 3" }));

    const note = await screen.findByRole("status");
    expect(note).toHaveTextContent(
      "“Gabriel” matches several players: Gabriel (ARS, DEF, £6.1m), Gabriel Martinelli (ARS, MID, £7.0m). Not shown.",
    );
    expect(note).toHaveTextContent("Not found: “Cole Palmer” (not in this season's squads).");
    expect(within(screen.getByRole("region", { name: "Comparison" })).getAllByRole("article")).toHaveLength(1);
  });

  it("allows at most 4 players", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    for (const n of ["Haaland", "Saka", "Gabriel", "Palmer"]) await user.click(box(n));
    expect(box("Raya")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Compare 4" })).toBeEnabled();
    await user.click(box("Palmer"));
    expect(box("Raya")).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Clear 3" }));
    expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();
  });

  it("shows a compare error and closes with Escape", async () => {
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": predictions(),
      "GET /api/compare": json(500, { detail: "Internal Server Error" }),
    });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.click(box("Haaland"));
    await user.click(box("Saka"));
    await user.click(screen.getByRole("button", { name: "Compare 2" }));
    expect(await screen.findByText("Couldn't compare players: Internal Server Error")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Comparison" })).not.toBeInTheDocument();
  });
});
