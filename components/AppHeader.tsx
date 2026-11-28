import type { ReactNode } from "react";

/** Navy app bar. The app name is always "Work Flow". */
export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 bg-navy pt-[env(safe-area-inset-top)] text-white">
      <div className="flex min-h-14 items-center justify-between gap-3 px-4">
        <span className="text-lg font-semibold tracking-tight">Work Flow</span>
        {children}
      </div>
    </header>
  );
}
