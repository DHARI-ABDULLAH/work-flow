import Link from "next/link";

/** Quiet link back to the list a page was opened from. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-my-2 -ml-1 flex min-h-11 items-center gap-1 self-start text-sm text-muted transition-colors hover:text-navy active:text-navy"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12.5 4.5 7 10l5.5 5.5" />
      </svg>
      {children}
    </Link>
  );
}
