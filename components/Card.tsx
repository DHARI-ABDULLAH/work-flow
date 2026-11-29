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
    <section className={`rounded-2xl border border-line bg-card p-4 md:p-5 ${className}`}>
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

/**
 * A card that holds the place of a list that has not loaded yet. It never shows a
 * count or an empty-state message: only soft lines. If the read failed, it says so.
 */
export function SectionSkeleton({
  label,
  rows = 2,
  failed = false,
}: {
  label: string;
  rows?: number;
  failed?: boolean;
}) {
  return (
    <Card label={label}>
      {failed ? (
        <p role="alert" className="mt-1 text-base text-muted">
          This could not be loaded. Trying again.
        </p>
      ) : (
        <div role="status" aria-label={`Loading ${label.toLowerCase()}`} className="mt-3 flex flex-col gap-4">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i}>
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="mt-2 h-3 w-1/2" />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
