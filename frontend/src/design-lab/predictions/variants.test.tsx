/**
 * Smoke tests for the design variants: each one renders the same data as the original page,
 * passes the filters to the same API call and can open the compare panel.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { comparison, PLAYERS, predictions, status } from "../../test/fixtures";
import { mockApi } from "../../test/mockApi";
import { playerOptions } from "../../test/teamFixtures";
import { fold } from "./shared/search";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS = [
  ["A", VariantA],
  ["B", VariantB],
  ["C", VariantC],
] as const;

function renderVariant(Page: () => React.JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "/", element: <Page /> }]);
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

function api() {
  return mockApi({
    "GET /api/status": status(),
    "GET /api/predictions": predictions(),
    "GET /api/compare": comparison(PLAYERS.slice(0, 2)),
  });
}

describe.each(VARIANTS)("variant %s", (_, Page) => {
  it("shows every player from the predictions response", async () => {
    api();
    renderVariant(Page);
    for (const p of PLAYERS) expect(await screen.findAllByText(p.name)).not.toHaveLength(0);
  });

  it("sends the position filter to the predictions API", async () => {
    const calls = api();
    const user = renderVariant(Page);
    await screen.findAllByText("Haaland");
    // A select (D) or a group of buttons (A-C), both named "Position".
    const select = screen.queryByRole("combobox", { name: "Position" });
    if (select) await user.selectOptions(select, "DEF");
    else await user.click(within(screen.getByRole("group", { name: "Position" })).getByRole("button", { name: "DEF" }));
    await waitFor(() => {
      expect(calls.callsTo("/api/predictions").at(-1)?.url.searchParams.get("position")).toBe("DEF");
    });
  });

  it("compares two selected players", async () => {
    const calls = api();
    const user = renderVariant(Page);
    await user.click(await screen.findByRole("checkbox", { name: "Select Haaland to compare" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Saka to compare" }));
    await user.click(screen.getByRole("button", { name: /^Compare/ }));
    await waitFor(() => {
      expect(calls.callsTo("/api/compare")).toHaveLength(1);
    });
  });
});

describe("variant C", () => {
  it("asks for the top 20 and ticks a player when the area around the circle is clicked", async () => {
    const calls = api();
    const user = renderVariant(VariantC);
    const box = await screen.findByRole("checkbox", { name: "Select Haaland to compare" });
    expect(calls.callsTo("/api/predictions")[0]?.url.searchParams.get("top_n")).toBe("20");
    const target = box.closest("label");
    if (!target) throw new Error("no hit target");
    await user.click(target);
    expect(box).toBeChecked();
  });
});

describe("variant C player search", () => {
  it("finds players outside the top 30 by name, ignoring accents and case", async () => {
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": predictions(),
      "GET /api/players": playerOptions(),
    });
    const user = renderVariant(VariantC);
    await screen.findAllByText("Haaland");
    await user.type(screen.getByRole("searchbox", { name: "Search players" }), "ÖDEG");
    expect(await screen.findByText("1 match")).toBeInTheDocument();
    expect(screen.getAllByText("Odegaard").length).toBeGreaterThan(0);
    expect(screen.queryByRole("checkbox", { name: "Select Haaland to compare" })).not.toBeInTheDocument();
  });

  it("applies the position filter to the search too", async () => {
    mockApi({
      "GET /api/status": status(),
      "GET /api/predictions": predictions(),
      "GET /api/players": playerOptions(),
    });
    const user = renderVariant(VariantC);
    await screen.findAllByText("Haaland");
    await user.type(screen.getByRole("searchbox", { name: "Search players" }), "sa"); // Saka, Saliba, Isak...
    expect(await screen.findByText(/^\d+ matches$/)).toBeInTheDocument();
    await user.click(within(screen.getByRole("group", { name: "Position" })).getByRole("button", { name: "DEF" }));
    // Saliba (DEF) stays, Saka (MID) goes.
    await waitFor(() => {
      expect(screen.queryByText("Saka")).not.toBeInTheDocument();
    });
    expect(screen.getAllByText("Saliba").length).toBeGreaterThan(0);
  });
});

describe("fold", () => {
  it("drops accents and case", () => {
    expect(fold("Ødegaard")).toBe("odegaard");
    expect(fold("Groß")).toBe("gross");
    expect(fold("  Gyökeres ")).toBe("gyokeres");
  });
});
