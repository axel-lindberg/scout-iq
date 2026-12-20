import { screen } from "@testing-library/react";
import { json, mockApi } from "../../test/mockApi";
import { predictions, status } from "../../test/fixtures";
import { renderApp } from "../../test/render";

describe("header", () => {
  it("shows season, gameweek, data freshness and first kickoff", async () => {
    mockApi({ "GET /api/status": status({ updated_at: "2026-11-20T09:30:00+00:00" }), "GET /api/predictions": predictions() });
    renderApp();
    expect(await screen.findByText("2026-27 · Gameweek 11")).toBeInTheDocument();
    expect(screen.getByText("Updated after GW 10")).toHaveAttribute("title", expect.stringMatching(/^Predictions made .*20/));
    expect(screen.getByText(/· first kickoff/)).toBeInTheDocument();
    const time = screen.getByText((_, el) => el?.tagName === "TIME");
    expect(time).toHaveAttribute("dateTime", "2026-11-22T12:30:00+00:00");
    expect(time.textContent).toMatch(/22/);
    expect(screen.getByRole("link", { name: "ScoutIQ" })).toHaveAttribute("href", "/");
  });

  it("shows when the status call fails", async () => {
    mockApi({ "GET /api/status": json(500, { detail: "boom" }), "GET /api/predictions": predictions() });
    renderApp();
    expect(await screen.findByText("Couldn't reach the server")).toBeInTheDocument();
    expect(screen.getByText("boom")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask the scout" })).not.toBeInTheDocument();
  });
});

describe("routing", () => {
  it("shows a not-found page for unknown client routes", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    const { user } = renderApp("/no-such-page");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back to predictions" }));
    expect(await screen.findByRole("heading", { name: "Expected points" })).toBeInTheDocument();
  });
});
