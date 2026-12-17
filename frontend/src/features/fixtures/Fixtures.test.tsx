import { screen, waitFor, within } from "@testing-library/react";
import { mockApi } from "../../test/mockApi";
import { status } from "../../test/fixtures";
import { fixtures } from "../../test/fixtureDifficulty";
import { renderApp } from "../../test/render";

const teamRows = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getByRole("rowheader").textContent);
const row = (name: RegExp) => within(screen.getByRole("row", { name }));

function setup(path = "/fixtures") {
  mockApi({ "GET /api/status": status(), "GET /api/fixtures": fixtures() });
  return renderApp(path);
}

describe("fixtures page", () => {
  it("shows every team's projected goal difference, with doubles stacked and blanks marked", async () => {
    setup();
    await screen.findByRole("table");
    expect(teamRows()).toEqual(["ARS UnitedARS", "CHE UnitedCHE", "LIV UnitedLIV", "SUN UnitedSUN"]);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Team", "Goal diff", "GW11", "GW12", "GW13"]);
    const liv = row(/^LIV/);
    expect(liv.getAllByRole("cell")[0]).toHaveTextContent("−0.3"); // 5.73 xG − 6.03 conceded
    expect(liv.getAllByRole("cell")[0]).toHaveTextContent("4 matches");
    expect(within(liv.getAllByRole("cell")[2] as HTMLElement).getAllByRole("button").map((b) => b.textContent)).toEqual(["ARS (H)", "SUN (A)"]);
    expect(row(/^SUN/).getAllByRole("cell")[3]).toHaveTextContent("Blank gameweek");
  });

  it("switches to xG or clean sheets, which re-sorts, recolours and lands in the URL", async () => {
    const { user, router } = setup();
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Attack" }));
    expect(screen.getByRole("columnheader", { name: "xG" })).toBeInTheDocument();
    expect(teamRows()[1]).toMatch(/^LIV/); // 5.7 xG with the double
    const arsFirst = () => row(/^ARS/).getAllByRole("button")[0];
    expect(arsFirst()).toHaveClass("bg-fdr-1"); // the most xG of any fixture
    await user.click(screen.getByRole("button", { name: "Defence" }));
    expect(screen.getByRole("columnheader", { name: "Clean sheets" })).toBeInTheDocument();
    expect(teamRows()[0]).toMatch(/^CHE/);
    expect(arsFirst()).not.toHaveClass("bg-fdr-1");
    await user.click(screen.getByRole("button", { name: "Hardest first" }));
    expect(teamRows()[0]).toMatch(/^SUN/);
    expect(router.state.location.search).toBe("?mode=defence&order=hardest");
  });

  it("shows the values in the pills on request, and every number on hover", async () => {
    const { user } = setup();
    await screen.findByRole("table");
    const pill = () => row(/^ARS/).getAllByRole("button")[0] as HTMLElement;
    expect(pill()).toHaveTextContent(/^SUN \(H\)$/);
    await user.click(screen.getByRole("button", { name: "Show values" }));
    expect(pill()).toHaveTextContent(/^\+0\.3SUN \(H\)$/);
    await user.hover(pill());
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("Home v SUN FC");
    expect(tip).toHaveTextContent("xG 2.06 · xG conceded 1.76");
    expect(pill()).toHaveAccessibleDescription(/Clean sheet 17%/);
  });

  it("picks several teams from the dropdown, which stays open, and clears them", async () => {
    const { user, router } = setup();
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Teams: All teams" }));
    const menu = () => within(screen.getByRole("list", { name: "Teams to show" }));
    await user.click(menu().getByRole("button", { name: /CHE United/ }));
    expect(screen.getByRole("button", { name: "Teams: CHE United" })).toBeInTheDocument();
    await user.click(menu().getByRole("button", { name: /ARS United/ }));
    expect(teamRows()).toEqual(["ARS UnitedARS", "CHE UnitedCHE"]);
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?teams=ARS%2CCHE");

    await user.click(menu().getByRole("button", { name: /ARS United/ })); // untick
    expect(teamRows()).toEqual(["CHE UnitedCHE"]);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(teamRows()).toHaveLength(4);
    expect(router.state.location.search).toBe("");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("list", { name: "Teams to show" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Teams: All teams" })).toHaveFocus();
  });

  it("restores a shared comparison from the URL", async () => {
    setup("/fixtures?mode=attack&order=hardest&teams=ARS,LIV,XXX");
    await waitFor(() => {
      expect(teamRows()).toEqual(["LIV UnitedLIV", "ARS UnitedARS"]);
    });
    expect(screen.getByRole("button", { name: "Attack" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Hardest first" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Teams: 2 teams" })).toBeInTheDocument();
  });

  it("shows every team when the URL names no known club", async () => {
    setup("/fixtures?teams=XYZ");
    await screen.findByRole("table");
    expect(teamRows()).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Teams: All teams" })).toBeInTheDocument();
  });

  it("is in the header navigation", async () => {
    const { user, router } = setup("/");
    await user.click(await screen.findByRole("link", { name: "Fixtures" }));
    expect(router.state.location.pathname).toBe("/fixtures");
  });
});
