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
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";

const VARIANTS = [
  ["A", VariantA],
  ["B", VariantB],
  ["C", VariantC],
  ["D", VariantD],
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
