import Link from "next/link";
import { BrandHeader } from "@/components/BrandHeader";
import { CONTAINER } from "@/components/layout";

/** Shown for an address that does not exist. */
export default function NotFound() {
  return (
    <>
      <BrandHeader />
      <main className={`${CONTAINER} flex flex-1 flex-col items-start gap-4 py-12 md:py-16`}>
        <p className="text-base font-medium text-muted">404</p>
        <h1 className="text-3xl font-semibold text-navy md:text-4xl">This page was not found</h1>
        <p className="max-w-prose text-base text-ink">
          The address may be wrong, or the page may have moved. Nothing has been changed.
        </p>
        <Link
          href="/work"
          className="mt-2 inline-flex min-h-12 items-center rounded-xl bg-teal px-6 text-base font-medium text-white transition-opacity hover:opacity-90 active:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          Back to My work
        </Link>
      </main>
    </>
  );
}
