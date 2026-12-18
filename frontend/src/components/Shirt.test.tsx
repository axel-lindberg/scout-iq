import { render, screen } from "@testing-library/react";
import { KITS, kitFor } from "../lib/kits";
import { Shirt } from "./Shirt";

describe("shirts", () => {
  it("picks the club's kit by team code, the goalkeeper kit for keepers, none for unknown clubs", () => {
    expect(kitFor(3, false)).toBe(KITS[3]?.home);
    expect(kitFor(3, true)).toBe(KITS[3]?.gk);
    expect(kitFor(999, false)).toBeNull();
    expect(kitFor(null, false)).toBeNull();
  });

  it("draws the kit as an inline SVG, with long sleeves for goalkeepers", () => {
    const { container, rerender } = render(<Shirt teamCode={3} size={40} />);
    const svg = screen.getByTestId("shirt");
    expect(svg).toHaveAttribute("data-kit", "3");
    expect(svg).toHaveAttribute("aria-hidden", "true"); // decorative: the name is next to it
    expect(svg).toHaveAttribute("width", "40");
    expect(svg).toHaveAttribute("height", "53");
    expect(container.querySelector("img")).toBeNull(); // no hotlinked images
    rerender(<Shirt teamCode={3} isGoalkeeper size={40} />);
    expect(screen.getByTestId("shirt")).toHaveAttribute("data-kit", "3_gk");
  });

  it("shows the plain shirt without a code or for a club we haven't drawn", () => {
    const { rerender } = render(<Shirt teamCode={null} size={40} />);
    expect(screen.getByTestId("shirt-fallback")).toBeInTheDocument();
    rerender(<Shirt teamCode={999} size={40} />);
    expect(screen.getByTestId("shirt-fallback")).toBeInTheDocument();
  });

  it("renders every club's kits with ids unique to each shirt", () => {
    const codes = Object.keys(KITS).map(Number);
    const { container } = render(
      <>
        {codes.flatMap((c) => [
          <Shirt key={`${c}`} teamCode={c} />,
          <Shirt key={`${c}gk`} teamCode={c} isGoalkeeper />,
        ])}
      </>,
    );
    expect(screen.getAllByTestId("shirt")).toHaveLength(codes.length * 2);
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Every url(#id) reference points at an element in the same shirt.
    for (const svg of container.querySelectorAll("svg")) {
      const own = new Set([...svg.querySelectorAll("[id]")].map((el) => el.id));
      for (const m of svg.innerHTML.matchAll(/url\(#([^)]+)\)/g)) expect(own).toContain(m[1]);
    }
  });

  it("uses only #rrggbb colours in the kit table", () => {
    const colours = JSON.stringify(KITS).match(/"#[^"]*"/g) ?? [];
    expect(colours.length).toBeGreaterThan(100);
    for (const c of colours) expect(c).toMatch(/^"#[0-9a-f]{6}"$/);
  });
});
