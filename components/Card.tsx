import type { ReactNode } from "react";

/** Soft card: white, one thin line, rounded corners, no shadow. */
export function Card({
  label,
  children,
  className = "",
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-line bg-card p-4 ${className}`}>
      {label ? <h2 className="text-sm text-muted">{label}</h2> : null}
      {children}
    </section>
  );
}

/** A calm message shown in place of content that could not be loaded. */
export function Notice({ title, detail }: { title: string; detail?: string | null }) {
  return (
    <Card>
      <p role="alert" className="text-base font-medium text-ink">
        {title}
      </p>
      {detail ? <p className="mt-1 text-sm break-words text-muted">{detail}</p> : null}
    </Card>
  );
}

/** Soft placeholder block for loading states. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-line/70 motion-reduce:animate-none ${className}`}
    />
  );
}
