import { screen, within } from "@testing-library/react";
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

  it("builds paths from the loaded squad, edits a card on the pitch and compares the totals", async () => {
    window.localStorage.setItem("scout-iq.team", JSON.stringify(TEAM));
    mockApi(api);
    const { user } = renderApp("/paths");

    // The start (no changes) and one GW11 card, selected, with the squad's points.
    expect(await screen.findByRole("button", { name: /Your squad before GW11/ })).toBeInTheDocument();
    expect(card(/^GW11, 54.6 points, no transfers, Path A total 54.6/)).toHaveAttribute("aria-pressed", "true");
    expect(points()).toBe("54.6");

    // A transfer on the pitch: the card shows it and the new points.
    await user.click(screen.getByRole("button", { name: "Remove Semenyo" }));
    await user.click(within(screen.getByRole("list", { name: "MIDs to buy" })).getByRole("button", { name: "Buy Mbeumo" }));
    expect(points()).toBe("56.2");
    expect(card(/^GW11, 56.2 points, Semenyo → Mbeumo, Path A total 56.2$/)).toBeInTheDocument();

    // An alternative from the start: path B, no transfers, behind A.
    await user.click(screen.getByRole("button", { name: /Your squad before GW11/ }));
    await user.click(screen.getByRole("button", { name: "Add GW11" }));
    expect(card(/^GW11, 54.6 points, no transfers, Path B total 54.6$/)).toHaveAttribute("aria-pressed", "true");
    expect(card(/Path A total 56.2, best/)).toBeInTheDocument();

    // Path A goes on into GW12: the total is the sum, and Path A's GW11 card no longer ends a path.
    await user.click(screen.getByRole("button", { name: /^Add GW12 after GW11 \(Path A\)/ }));
    expect(card(/^GW12, 56.2 points, no transfers, Path A total 112.4$/)).toBeInTheDocument();
    expect(screen.getByText("GW11–12 total")).toBeInTheDocument();

    // Remembered for this squad.
    const stored = JSON.parse(window.localStorage.getItem("scout-iq.paths") ?? "{}") as { tree: { nodes: unknown[] } };
    expect(stored.tree.nodes).toHaveLength(3);

    // Delete, then undo.
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("button", { name: /Path A total 112.4/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(card(/Path A total 112.4/)).toHaveAttribute("aria-pressed", "true");
  });
});
