import type { ComponentPropsWithoutRef } from "react";

/** The design system's card: surface, 1px border, 28px corners. `hover` lifts it like a link. */
export function Card({ className = "", hover = false, ...props }: ComponentPropsWithoutRef<"section"> & { hover?: boolean }) {
  return <section className={`ui-card p-6 sm:p-7 ${hover ? "ui-card-hover" : ""} ${className}`} {...props} />;
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-sm text-bad">
      {children}
    </p>
  );
}
