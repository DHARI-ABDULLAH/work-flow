import { CONTAINER } from "@/components/layout";

/** Calm, text-only footer, full width, on every page. */
export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-card pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div
        className={`${CONTAINER} flex flex-col gap-1 py-6 text-sm text-muted md:flex-row md:flex-wrap md:items-center md:gap-x-6`}
      >
        <p className="font-medium text-ink">Work Flow - one place for requests, spare parts and equipment</p>
        <p>Demo data, not real plant data</p>
        <p>Built for the KGOC AI Hackathon</p>
        <p className="md:ml-auto">2026</p>
      </div>
    </footer>
  );
}
