import { useState } from "react";
import { badgeUrl } from "../lib/badges";

interface Props {
  /** FPL team code (not the team id); null/undefined shows a plain disc. */
  teamCode: number | null | undefined;
  /** Displayed size in px (square). */
  size?: number;
  className?: string;
}

/** A club's badge (decorative: the club's name is always shown next to it). A plain disc if it fails. */
export function Badge({ teamCode, size = 28, className = "" }: Props) {
  const src = teamCode == null ? null : badgeUrl(teamCode, size);
  const [failed, setFailed] = useState<string | null>(null); // the src that failed, so a new one retries
  if (src === null || failed === src)
    return (
      <span
        aria-hidden="true"
        data-testid="badge-fallback"
        className={`inline-block shrink-0 rounded-full bg-surface-3 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none ${className}`}
      onError={() => {
        setFailed(src);
      }}
    />
  );
}
