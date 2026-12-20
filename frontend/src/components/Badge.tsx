import { SHIRT_ASPECT } from "../lib/kits";
import { Shirt } from "./Shirt";

interface Props {
  /** FPL team code (not the team id); null/undefined, or a club without a kit, shows the plain shirt. */
  teamCode: number | null | undefined;
  /** Displayed size in px (square box). */
  size?: number;
  className?: string;
}

/**
 * A club's mark next to its name: our own drawn home shirt (lib/kits.ts), centred in a square box.
 * Not the club crest: crests are trademarks, and the public site uses only our own art.
 * Decorative: the club's name is always shown next to it.
 */
export function Badge({ teamCode, size = 28, className = "" }: Props) {
  return (
    <span
      aria-hidden="true"
      data-testid="club-mark"
      className={`inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size }}
    >
      <Shirt teamCode={teamCode} size={Math.round(size / SHIRT_ASPECT)} />
    </span>
  );
}
