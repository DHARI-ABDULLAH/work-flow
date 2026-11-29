"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut, switchRole } from "@/app/actions";
import { CONTAINER } from "@/components/layout";
import type { NavItem } from "@/lib/nav";

/** A request page belongs to My work, so that item stays selected there. */
function isActive(href: string, pathname: string): boolean {
  if (href === "/work") return pathname.startsWith("/work") || pathname.startsWith("/requests");
  return pathname.startsWith(href);
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/**
 * The full-width navy header of the signed-in pages: the app name, the menu for
 * the role and the role with its "Switch role" button. Below 768px the menu is
 * a button that opens a panel with the same links.
 */
export function SiteHeader({ roleName, items }: { roleName: string; items: NavItem[] }) {
  const pathname = usePathname();
  // The panel is open for one page only: moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  return (
    <header
      className="sticky top-0 z-30 bg-navy pt-[env(safe-area-inset-top)] text-white"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpenOn(null);
      }}
    >
      <div className={`${CONTAINER} flex min-h-14 items-center justify-between gap-3`}>
        <div className="flex min-w-0 items-center gap-4 lg:gap-6">
          <Link
            href="/work"
            className={`inline-flex min-h-11 items-center rounded-md text-lg font-semibold tracking-tight whitespace-nowrap ${FOCUS}`}
          >
            Work Flow
          </Link>

          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {items.map((item) => {
                const active = isActive(item.href, pathname);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium whitespace-nowrap transition-colors lg:px-3 ${FOCUS} ${
                        active ? "bg-white/15 text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {item.label}
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-white lg:inset-x-3"
                        />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 lg:gap-3">
          <span className="text-sm whitespace-nowrap">{roleName}</span>
          <form action={switchRole} className="hidden md:block">
            <SwitchRoleButton />
          </form>
          <form action={signOut} className="hidden md:block">
            <SignOutButton />
          </form>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpenOn(open ? null : pathname)}
            className={`-mr-2 inline-flex size-11 items-center justify-center rounded-lg transition-colors hover:bg-white/10 active:bg-white/15 md:hidden ${FOCUS}`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-full border-t border-white/15 bg-navy shadow-lg md:hidden"
        >
          <nav aria-label="Menu" className={`${CONTAINER} py-2`}>
            <ul className="flex flex-col">
              {items.map((item) => {
                const active = isActive(item.href, pathname);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-12 items-center rounded-lg px-3 text-base transition-colors ${FOCUS} ${
                        active ? "bg-white/15 font-semibold text-white" : "text-white/80 hover:bg-white/10"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/15 px-3 pt-3 pb-2">
              <form action={switchRole}>
                <SwitchRoleButton />
              </form>
              <form action={signOut}>
                <SignOutButton />
              </form>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}

function SwitchRoleButton() {
  return (
    <button
      type="submit"
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/50 px-3.5 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-white/10 active:bg-white/15 ${FOCUS}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 7h11M12 4l3 3-3 3" />
        <path d="M16 13H5M8 10l-3 3 3 3" />
      </svg>
      Switch role
    </button>
  );
}

/** Ends the sign-in (not only the role). Quieter than "Switch role". */
export function SignOutButton() {
  return (
    <button
      type="submit"
      className={`inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-white/85 transition-colors hover:bg-white/10 hover:text-white active:bg-white/15 ${FOCUS}`}
    >
      Sign out
    </button>
  );
}
