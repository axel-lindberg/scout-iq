/** A tiny decorative line chart (the numbers are always printed next to it). */
interface Props {
  values: readonly number[];
  /** Shared y maximum so lines are comparable between rows. */
  max: number;
  width?: number;
  height?: number;
  className?: string;
}

export function Sparkline({ values, max, width = 64, height = 18, className = "" }: Props) {
  if (values.length < 2) return null;
  const pad = 2;
  const x = (i: number) => pad + (i * (width - 2 * pad)) / (values.length - 1);
  const y = (v: number) => height - pad - (Math.max(0, v) / Math.max(max, 1e-6)) * (height - 2 * pad);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(0)} cy={y(values[0] ?? 0)} r="2" fill="currentColor" />
      <circle cx={x(last)} cy={y(values[last] ?? 0)} r="1.5" fill="currentColor" opacity="0.5" />
    </svg>
  );
}
