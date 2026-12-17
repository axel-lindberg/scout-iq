import { screen, waitFor, within } from "@testing-library/react";
import { json, mockApi } from "../../test/mockApi";
import { PLAYERS, predictions, status } from "../../test/fixtures";
import { fixtures } from "../../test/fixtureDifficulty";
import { renderApp } from "../../test/render";
import { playerOptions } from "../../test/teamFixtures";
import { fold } from "./search";

const list = () => screen.getByRole("list", { name: /^Players ranked/ });
const rowNames = () => within(list()).getAllByRole("listitem").map((li) => within(li).getAllByRole("button")[0]?.textContent ?? "");
/** The side card (the phone copy under a tapped row is the same component). */
const card = () => within(screen.getByRole("complementary", { name: "Selected player" })).getByRole("article");
const tick = (name: string) => screen.getByRole("checkbox", { name: `Select ${name} to compare` });

describe("predictions list", () => {
  it("ranks players with their tags, xPts and availability", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    const names = rowNames();
    ["Haaland", "Saka", "Gabriel", "Palmer", "Raya"].forEach((name, i) => {
      expect(names[i]).toMatch(new RegExp(`^${String(i + 1)}${name}`));
    });
    expect(names[1]).toContain("ARS");
    expect(names[1]).toContain("MID");
    expect(names[1]).toContain("TOT (A)");
    expect(names[1]).toContain("75%"); // doubtful players show their chance
    expect(names[1]).toContain("4.5");
    expect(names[0]).not.toContain("%"); // fit players don't
    expect(screen.getByText("Gameweek 11 · 5 players")).toBeInTheDocument();
  });

  it("shows the first player in the card: next GW, five-GW total, trend and each gameweek", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    expect(card()).toHaveAccessibleName("Haaland details");
    expect(card()).toHaveTextContent("7.1Expected points, next GW");
    expect(card()).toHaveTextContent("27.4Next 5 GWs"); // 7.1 + 6.1 + 0 + 7.1 + 7.1
    expect(within(card()).getByRole("group", { name: /expected points over the next 5 gameweeks/ })).toBeInTheDocument();
    const gws = within(within(card()).getByRole("list", { name: "Next 5 gameweeks" })).getAllByRole("listitem");
    expect(gws.map((g) => g.textContent)).toEqual(["GW11BUR (H)7.1", "GW12LIV (H)6.1", "GW13Blank0.0", "GW14BOU (H)7.1", "GW15EVE (A)7.1"]);
  });

  it("opens a player in the card when the row is clicked, with their news", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    const saka = within(list()).getAllByRole("button", { pressed: false })[0];
    if (!saka) throw new Error("no row");
    await user.click(saka);
    expect(saka).toHaveAttribute("aria-pressed", "true");
    expect(card()).toHaveAccessibleName("Saka details");
    expect(card()).toHaveTextContent("Hamstring - 75% chance of playing");
    expect(within(card()).getByText("75% · doubtful")).toBeInTheDocument();
  });

  it("keeps the shown player in the card when its row is clicked again", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    const palmer = within(list()).getAllByRole("button").find((b) => b.textContent.includes("Palmer"));
    if (!palmer) throw new Error("no row");
    await user.click(palmer);
    await user.click(palmer);
    expect(card()).toHaveAccessibleName("Palmer details");
  });

  it("can add the shown player to the comparison from the card", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.click(within(card()).getByRole("button", { name: "Add to compare" }));
    expect(tick("Haaland")).toBeChecked();
    expect(within(card()).getByRole("button", { name: "✓ Added to compare" })).toHaveAttribute("aria-pressed", "true");
  });

  it("ticks a player when the area around the small circle is clicked", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    const box = await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    const target = box.closest("label");
    if (!target) throw new Error("no hit target");
    await user.click(target);
    expect(box).toBeChecked();
  });

  it("asks for the top 20 and sends the position filter straight away", async () => {
    const api = mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    expect(api.callsTo("/api/predictions")[0]?.url.searchParams.toString()).toBe("top_n=20&horizon=5");
    const position = screen.getByRole("group", { name: "Position" });
    await user.click(within(position).getByRole("button", { name: "DEF" }));
    expect(within(position).getByRole("button", { name: "DEF" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(api.callsTo("/api/predictions").at(-1)?.url.searchParams.get("position")).toBe("DEF");
    });
  });

  it("debounces the team and price filters into one request each", async () => {
    const api = mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });

    await user.type(screen.getByLabelText("Team"), "ars");
    await waitFor(() => {
      expect(api.callsTo("/api/predictions").at(-1)?.url.searchParams.get("team")).toBe("ars");
    });
    const teams = api.callsTo("/api/predictions").map((c) => c.url.searchParams.get("team"));
    expect(teams).toEqual([null, "ars"]); // not "a", "ar", "ars"

    await user.type(screen.getByLabelText("Max £m"), "6.5");
    await waitFor(() => {
      const last = api.callsTo("/api/predictions").at(-1)?.url.searchParams;
      expect(last?.get("max_price")).toBe("6.5");
      expect(last?.get("team")).toBe("ars");
    });
  });

  it("doesn't send a price of zero, which the API would reject", async () => {
    const api = mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.type(screen.getByLabelText("Max £m"), "0");
    await new Promise((r) => setTimeout(r, 400));
    expect(api.callsTo("/api/predictions").every((c) => !c.url.searchParams.has("max_price"))).toBe(true);
  });

  it("can rank by the next five gameweeks", async () => {
    const api = mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.click(within(screen.getByRole("group", { name: "Rank by" })).getByRole("button", { name: "Next 5" }));
    await waitFor(() => {
      expect(api.callsTo("/api/predictions").at(-1)?.url.searchParams.get("rank_by")).toBe("horizon");
    });
    expect(rowNames()[0]).toContain("27.45 GWs");
  });

  it("still works when the API sends only the next gameweek", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions(PLAYERS, false) });
    renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    expect(within(card()).queryByRole("group")).not.toBeInTheDocument(); // no trend for one point
    expect(within(within(card()).getByRole("list")).getAllByRole("listitem")).toHaveLength(1);
  });

  it("shows an empty state", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions([]) });
    renderApp();
    expect(await screen.findByText("No players match these filters.")).toBeInTheDocument();
  });

  it("shows a loading state, then the API's error message, and can retry", async () => {
    let fail = true;
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": () => (fail ? json(500, { detail: "Model not loaded" }) : predictions()),
    });
    const { user } = renderApp();
    expect(screen.getByText("Loading predictions…")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load predictions: Model not loaded");

    fail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("checkbox", { name: "Select Haaland to compare" })).toBeInTheDocument();
  });

  it("turns FastAPI validation errors into a readable message", async () => {
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": json(422, {
        detail: [{ type: "greater_than", loc: ["query", "max_price"], msg: "Input should be greater than 0" }],
      }),
    });
    renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid request (max_price: Input should be greater than 0)");
  });

  it("explains when the server can't be reached at all", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    renderApp();
    expect(await screen.findByText("Couldn't reach the server")).toBeInTheDocument();
    expect(await screen.findByText(/Couldn't load predictions: Couldn't reach the server/)).toBeInTheDocument();
  });
});

describe("player search", () => {
  const withPlayers = () =>
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions(), "GET /api/players": playerOptions() });

  it("finds players outside the top 20 by name, ignoring accents and case", async () => {
    withPlayers();
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.type(screen.getByRole("searchbox", { name: "Search players" }), "ÖDEG");
    expect(await screen.findByText("1 match")).toBeInTheDocument();
    expect(rowNames()[0]).toContain("Odegaard");
    expect(screen.queryByRole("checkbox", { name: "Select Haaland to compare" })).not.toBeInTheDocument();
  });

  it("applies the position filter to the search too", async () => {
    withPlayers();
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.type(screen.getByRole("searchbox", { name: "Search players" }), "sa"); // Saka, Saliba, Isak...
    expect(await screen.findByText(/^\d+ matches$/)).toBeInTheDocument();
    await user.click(within(screen.getByRole("group", { name: "Position" })).getByRole("button", { name: "DEF" }));
    await waitFor(() => {
      expect(rowNames().some((n) => n.includes("Saka"))).toBe(false);
    });
    expect(rowNames().some((n) => n.includes("Saliba"))).toBe(true);
  });

  it("matches the team filter like the list does: short name or part of the club name", async () => {
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": predictions(),
      "GET /api/players": playerOptions(),
      "GET /api/fixtures": fixtures(), // club names: "ARS United", "LIV United", ...
    });
    const { user } = renderApp();
    await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    await user.type(screen.getByRole("textbox", { name: "Team" }), "united");
    await user.type(screen.getByRole("searchbox", { name: "Search players" }), "saka");
    expect(await screen.findByText("1 match")).toBeInTheDocument();
    expect(rowNames()[0]).toContain("Saka");
  });

  it("keeps search results' fixtures when the predictions fail", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": json(500, { detail: "Model missing." }), "GET /api/players": playerOptions() });
    const { user } = renderApp();
    await screen.findByText(/Model missing/);
    await user.type(screen.getByRole("searchbox", { name: "Search players" }), "saka");
    expect(await screen.findByText("1 match")).toBeInTheDocument();
    expect(within(card()).getByRole("list", { name: "Next 5 gameweeks" })).toBeInTheDocument();
  });

  it("folds accents and case", () => {
    expect(fold("Ødegaard")).toBe("odegaard");
    expect(fold("Groß")).toBe("gross");
    expect(fold("  Gyökeres ")).toBe("gyokeres");
  });
});
