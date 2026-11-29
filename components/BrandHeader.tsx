import Link from "next/link";
import { CONTAINER } from "@/components/layout";

/**
 * The navy header with the app name only: sign-in, the 404 page, error pages and
 * the moment before the signed-in header (with the menu) has loaded.
 */
export function BrandHeader({ href = "/" }: { href?: string }) {
  return (
    <header className="sticky top-0 z-30 bg-navy pt-[env(safe-area-inset-top)] text-white">
      <div className={`${CONTAINER} flex min-h-14 items-center`}>
        <Link
          href={href}
          className="inline-flex min-h-11 items-center rounded-md text-lg font-semibold tracking-tight whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Work Flow
        </Link>
      </div>
    </header>
  );
}
