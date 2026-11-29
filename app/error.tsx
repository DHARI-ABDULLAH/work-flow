"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { BrandHeader } from "@/components/BrandHeader";
import { CONTAINER } from "@/components/layout";

/** Shown instead of a blank "server error" page when something unexpected fails. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";

  return (
    <>
      <BrandHeader />
      <main className={`${CONTAINER} flex flex-1 flex-col items-start gap-4 py-10 md:py-14`}>
        <h1 className="text-2xl font-semibold tracking-tight text-navy md:text-3xl">This page could not be loaded</h1>
        <p role="alert" className="text-base text-ink">
          Something went wrong while loading this page. Your data has not been changed.
        </p>
        {digest ? <p className="text-sm text-muted">Error reference: {digest}</p> : null}
        <button
          type="button"
          onClick={() => retry()}
          className="mt-2 min-h-12 w-full rounded-xl bg-teal px-4 text-base font-medium text-white hover:opacity-90 active:opacity-90"
        >
          Try again
        </button>
      </main>
    </>
  );
}
