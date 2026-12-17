import { screen } from "@testing-library/react";
import { json, mockApi } from "../../test/mockApi";
import { predictions, status } from "../../test/fixtures";
import { openChat, renderApp } from "../../test/render";

describe("header", () => {
  it("shows season, gameweek, data freshness and first kickoff", async () => {
    mockApi({ "GET /api/status": status(), "GET /api/predictions": predictions() });
    renderApp();
    expect(await screen.findByText("2026-27 · Gameweek 11")).toBeInTheDocument();
    expect(screen.getByText(/Data through GW 10 · first kickoff/)).toBeInTheDocument();
    const time = screen.getByText((_, el) => el?.tagName === "TIME");
    expect(time).toHaveAttribute("dateTime", "2026-11-22T12:30:00+00:00");
    expect(time.textContent).toMatch(/22/);
    expect(screen.getByRole("link", { name: "ScoutIQ" })).toHaveAttribute("href", "/");
  });

  it("shows when the status call fails", async () => {
    mockApi({ "GET /api/status": json(500, { detail: "boom" }), "GET /api/predictions": predictions() });
    const { user } = renderApp();
    await openChat(user);
    expect(await screen.findByText("Couldn't reach the server")).toBeInTheDocument();
    expect(screen.getByText("boom")).toBeInTheDocument();
    expect(screen.getByText(/Chat is unavailable/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Question" })).toBeDisabled();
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
