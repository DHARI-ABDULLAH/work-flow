import Link from "next/link";
import { CONTAINER } from "@/components/layout";

/** The white bar every header shares: full width, sticky, thin line under it. */
export const HEADER = "sticky top-0 z-30 border-b border-line bg-card pt-[env(safe-area-inset-top)]";

/** The simple mark next to the name: a line that bends its way through the work. */
function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-7 shrink-0 text-navy" fill="none">
      <rect x="1" y="1" width="22" height="22" rx="6" fill="currentColor" />
      <path
        d="M7 7.5h6.5a2.75 2.75 0 0 1 0 5.5h-3a2.75 2.75 0 0 0 0 5.5H17"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The mark and "Work Flow" in navy. A link back to the start. */
export function Brand({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2.5 rounded-md text-lg font-semibold tracking-tight whitespace-nowrap text-navy"
    >
      <Mark />
      Work Flow
    </Link>
  );
}

/**
 * The white header with the app name only: sign-in, the 404 page, error pages and
 * the moment before the signed-in header (with the menu) has loaded. It keeps the
 * 3px strip the signed-in header has, empty, so the page does not move when that one arrives.
 */
export function BrandHeader({ href = "/", children }: { href?: string; children?: React.ReactNode }) {
  return (
    <header className={HEADER}>
      <div className={`${CONTAINER} flex min-h-14 items-center justify-between gap-3`}>
        <Brand href={href} />
        {children}
      </div>
      <div aria-hidden="true" className="h-[3px]" />
    </header>
  );
}
