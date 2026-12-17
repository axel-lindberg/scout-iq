import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TrendChart } from "./TrendChart";

const POINTS = [
  { gameweek: 15, value: 6.2, fixture: "CHE (H)" },
  { gameweek: 16, value: 6.3, fixture: "HUL (H)" },
  { gameweek: 17, value: 0, fixture: "" },
];

describe("TrendChart", () => {
  it("labels the y range and reads out a gameweek on keyboard focus", async () => {
    const user = userEvent.setup();
    render(<TrendChart points={POINTS} label="Haaland: expected points" />);
    expect(screen.getByRole("group", { name: "Haaland: expected points" })).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument(); // the blank pulls the range down to 0
    expect(screen.getByText("7")).toBeInTheDocument();
    await user.tab();
    await user.tab();
    expect(screen.getByText("6.3 xPts")).toBeInTheDocument();
    expect(screen.getByText("GW16 · HUL (H)")).toBeInTheDocument();
    await user.tab();
    expect(screen.getByText("GW17 · blank")).toBeInTheDocument();
  });
});
