import { act, screen, waitFor, within } from "@testing-library/react";
import { queryKeys } from "../../api/queries";
import { mockApi } from "../../test/mockApi";
import { status } from "../../test/fixtures";
import { renderApp } from "../../test/render";
import { playerOptions, SQUAD_IDS, teamAnalysis } from "../../test/teamFixtures";

const api = { "GET /api/status": status(), "GET /api/players": playerOptions(), "POST /api/team/analyze": teamAnalysis() };
const TEAM = { source: "manual", playerIds: SQUAD_IDS, bank: 0.9, freeTransfers: 2, entry: null, plan: null };

beforeEach(() => {
  window.localStorage.clear();
});

const card = (name: RegExp) => within(screen.getByRole("group", { name: /Paths, one card per gameweek/ })).getByRole("button", { name });
const points = () => screen.getByTestId("node-points").textContent;

describe("paths page", () => {
  it("asks for a team first", async () => {
    mockApi(api);
    renderApp("/paths");
    const main = await screen.findByRole("main");
    expect(await within(main).findByRole("link", { name: "My team" })).toHaveAttribute("href", "/my-team");
    expect(screen.getByRole("link", { name: "Paths" })).toHaveClass("bg-surface-3"); // in the header, active
  });

  it("starts with a full path, plays the best XI after every transfer, keeps your own lineup, and compares paths", async () => {
    window.localStorage.setItem("scout-iq.team", JSON.stringify(TEAM));
    mockApi(api);
    const { user } = renderApp("/paths");
    const graph = await screen.findByRole("group", { name: /Paths, one card per gameweek/ });
    const cards = () => within(graph).getAllByRole("button", { name: /^GW1\d,/ }).map((b) => b.getAttribute("aria-label"));

    // One card per gameweek from the start, each playing its best XI; Haaland blanks in GW13 (5-4-1, Isak captain).
    expect(cards()).toEqual([
      "GW11, 54.6 points, no transfers, 2 free transfers and £0.9m left",
      "GW12, 54.6 points, no transfers, 3 free transfers and £0.9m left",
      "GW13, 46.5 points, no transfers, 4 free transfers and £0.9m left",
      "GW14, 54.6 points, no transfers, 5 free transfers and £0.9m left",
      "GW15, 54.6 points, no transfers, 5 free transfers and £0.9m left, Path A total 264.9",
    ]);
    expect(card(/^GW11,/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Best XI, picked automatically")).toBeInTheDocument();

    // A transfer: this card and every card after it play the best XI with the new player.
    await user.click(screen.getByRole("button", { name: "Remove Semenyo" }));
    await user.click(within(screen.getByRole("list", { name: "MIDs to buy" })).getByRole("button", { name: "Buy Mbeumo" }));
    expect(cards()).toEqual([
      "GW11, 56.2 points, Semenyo → Mbeumo, 1 free transfer and £0.4m left",
      "GW12, 56.2 points, no transfers, 2 free transfers and £0.4m left",
      "GW13, 48.7 points, no transfers, 3 free transfers and £0.4m left",
      "GW14, 56.2 points, no transfers, 4 free transfers and £0.4m left",
      "GW15, 56.2 points, no transfers, 5 free transfers and £0.4m left, Path A total 273.5",
    ]);
    expect(points()).toBe("56.2"); // and in GW13 Mbeumo (5.5) took the armband from Isak

    // Every connector from the start to the selected card is highlighted, not only the last one.
    await user.click(card(/^GW14,/));
    expect(graph.querySelectorAll("path[data-on-path]")).toHaveLength(4);

    // Your own lineup in GW12 is kept (and marked) until you go back to the best XI.
    await user.click(card(/^GW12,/));
    await user.click(screen.getByRole("button", { name: "Make Raya captain" }));
    expect(card(/^GW12, 53.0 points, no transfers, own lineup, 2 free transfers and £0.4m left$/)).toBeInTheDocument();
    expect(screen.getByText("Your own lineup · best XI 56.2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Use best XI" }));
    expect(card(/^GW12, 56.2 points, no transfers, 2 free transfers and £0.4m left$/)).toBeInTheDocument();

    // A new path from your squad: all five gameweeks at once, compared with path A.
    await user.click(screen.getByRole("button", { name: /Your squad before GW11/ }));
    await user.click(screen.getByRole("button", { name: "New path" }));
    expect(cards()).toHaveLength(10);
    expect(card(/Path A total 273.5, best/)).toBeInTheDocument();
    expect(card(/^GW15, 54.6 points, no transfers, 5 free transfers and £0.9m left, Path B total 264.9$/)).toBeInTheDocument();
    expect(screen.getByText("−8.6")).toBeInTheDocument();

    // Remembered for this squad.
    const stored = JSON.parse(window.localStorage.getItem("scout-iq.paths") ?? "{}") as { tree: { nodes: unknown[] } };
    expect(stored.tree.nodes).toHaveLength(10);

    // Delete a card and what follows, then undo.
    await user.click(card(/^GW14, 56.2/));
    await user.click(screen.getByRole("button", { name: "Delete with what follows" }));
    expect(cards()).toHaveLength(8);
    expect(within(graph).getByRole("button", { name: /^Add GW14–15 after GW13 \(Path A\)/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(cards()).toHaveLength(10);
  });

  it("starts a new tree when a gameweek finishes while the page is open", async () => {
    window.localStorage.setItem("scout-iq.team", JSON.stringify(TEAM));
    mockApi(api);
    const { user, queryClient } = renderApp("/paths");
    const graph = await screen.findByRole("group", { name: /Paths, one card per gameweek/ });
    await user.click(screen.getByRole("button", { name: "Remove Semenyo" }));
    await user.click(within(screen.getByRole("list", { name: "MIDs to buy" })).getByRole("button", { name: "Buy Mbeumo" }));
    expect(within(graph).getByRole("button", { name: /^GW11, 56.2 points, Semenyo → Mbeumo/ })).toBeInTheDocument();

    // /api/players refetches after GW11: the predictions now start at GW12.
    const next = playerOptions();
    next.gameweeks = next.gameweeks.map((g) => g + 1);
    act(() => {
      queryClient.setQueryData(queryKeys.players, next);
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^GW11,/ })).not.toBeInTheDocument();
    });
    const fresh = screen.getByRole("group", { name: /Paths, one card per gameweek/ });
    expect(within(fresh).getByRole("button", { name: /^GW12, [\d.]+ points, no transfers/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(fresh).getAllByRole("button", { name: /^GW1\d,/ })).toHaveLength(5);
    expect(within(fresh).queryByRole("button", { name: /Mbeumo/ })).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem("scout-iq.paths") ?? "{}") as { firstGw: number };
    expect(stored.firstGw).toBe(12);
  });
});
