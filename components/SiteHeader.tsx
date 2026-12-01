"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut, switchRole } from "@/app/actions";
import { Brand, HEADER } from "@/components/BrandHeader";
import { CONTAINER } from "@/components/layout";
import type { NavItem } from "@/lib/nav";

/** A request page belongs to My work, so that item stays selected there. */
function isActive(href: string, pathname: string): boolean {
  if (href === "/work") return pathname.startsWith("/work") || pathname.startsWith("/requests");
  return pathname.startsWith(href);
}

const ICON = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/**
 * The white header of the signed-in pages. Left: the mark, the app name and the menu
 * of the role. Right: one button with the role and its colour that opens "Switch role"
 * and "Sign out". Under it a 3px line in the role's colour. Below 768px the menu
 * and the role actions are one button that opens a panel.
 */
export function SiteHeader({
  roleName,
  roleColour,
  items,
}: {
  roleName: string;
  roleColour: string;
  items: NavItem[];
}) {
  const pathname = usePathname();
  // The panel is open for one page only: moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  return (
    <header
      className={HEADER}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpenOn(null);
      }}
    >
      <div className={`${CONTAINER} flex min-h-14 items-center justify-between gap-3`}>
        <div className="flex min-w-0 items-stretch gap-4 lg:gap-8">
          <div className="flex items-center">
            <Brand href="/work" />
          </div>

          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex h-full items-stretch gap-1 lg:gap-2">
              {items.map((item) => {
                const active = isActive(item.href, pathname);
                return (
                  <li key={item.href} className="flex">
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative inline-flex min-h-14 items-center px-2 text-sm whitespace-nowrap transition-colors lg:px-3 ${
                        active ? "font-semibold text-navy" : "font-medium text-muted hover:text-navy"
                      }`}
                    >
                      {/* The bold text is reserved, so the menu does not shift when the active item changes. */}
                      <span className="inline-grid">
                        <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                          {item.label}
                        </span>
                        <span className="col-start-1 row-start-1">{item.label}</span>
                      </span>
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-navy lg:inset-x-3"
                        />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="shrink-0">
          <div className="hidden md:block">
            <RoleMenu roleName={roleName} roleColour={roleColour} />
          </div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpenOn(open ? null : pathname)}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-lg text-navy transition-colors hover:bg-page active:bg-page md:hidden"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" {...ICON}>
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      <div aria-hidden="true" className="h-[3px]" style={{ backgroundColor: roleColour }} />

      {open ? (
        <div id="mobile-menu" className="absolute inset-x-0 top-full border-b border-line bg-card shadow-lg md:hidden">
          <nav aria-label="Menu" className={`${CONTAINER} py-2`}>
            <ul className="flex flex-col">
              {items.map((item) => {
                const active = isActive(item.href, pathname);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-12 items-center border-l-2 px-3 text-base transition-colors hover:bg-page ${
                        active ? "border-navy font-semibold text-navy" : "border-transparent text-muted"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-2 border-t border-line pt-2">
              <p className="flex min-h-11 items-center gap-2 px-3 text-sm text-muted">
                <Dot colour={roleColour} />
                Signed in as {roleName}
              </p>
              <form action={switchRole}>
                <SwitchRoleItem className="min-h-12 px-3 text-base" />
              </form>
              <form action={signOut}>
                <SignOutItem className="min-h-12 px-3 text-base" />
              </form>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}

function Dot({ colour }: { colour: string }) {
  return <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colour }} />;
}

/**
 * The role button of the header: the role's dot and name with a small chevron. It opens a
 * menu with "Switch role" and "Sign out". Escape and a click outside close it; the arrow
 * keys move between the two items.
 */
function RoleMenu({ roleName, roleColour }: { roleName: string; roleColour: string }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const root = wrapper.current;
    root?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    function outside(event: Event) {
      if (root && !root.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const entries = [...(wrapper.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const at = entries.indexOf(document.activeElement as HTMLElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      entries[(at + step + entries.length) % entries.length]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapper} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-sm font-medium whitespace-nowrap text-navy transition-colors hover:border-navy/40 hover:bg-page active:bg-page"
      >
        <Dot colour={roleColour} />
        {roleName}
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          {...ICON}
        >
          <path d="M5 7.5 10 12.5 15 7.5" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={`${roleName} menu`}
          className="absolute top-full right-0 z-40 mt-2 w-48 overflow-hidden rounded-xl border border-line bg-card py-1 shadow-lg"
        >
          <form action={switchRole} role="none">
            <SwitchRoleItem className="px-3.5 text-sm" menu />
          </form>
          <form action={signOut} role="none">
            <SignOutItem className="px-3.5 text-sm" menu />
          </form>
        </div>
      ) : null}
    </div>
  );
}

const ITEM =
  "flex min-h-11 w-full items-center gap-2.5 text-left text-ink transition-colors hover:bg-page focus-visible:bg-page focus-visible:-outline-offset-2 active:bg-page";

function SwitchRoleItem({ className, menu = false }: { className: string; menu?: boolean }) {
  return (
    <button type="submit" role={menu ? "menuitem" : undefined} className={`${ITEM} ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0 text-muted" {...ICON}>
        <path d="M4 7h11M12 4l3 3-3 3" />
        <path d="M16 13H5M8 10l-3 3 3 3" />
      </svg>
      Switch role
    </button>
  );
}

function SignOutItem({ className, menu = false }: { className: string; menu?: boolean }) {
  return (
    <button type="submit" role={menu ? "menuitem" : undefined} className={`${ITEM} ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0 text-muted" {...ICON}>
        <path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
        <path d="M12 7l3 3-3 3M15 10H8" />
      </svg>
      Sign out
    </button>
  );
}

/** Ends the sign-in. On the role screen, where there is no role menu yet. */
export function SignOutButton() {
  return (
    <button
      type="submit"
      className="inline-flex min-h-11 items-center rounded-full border border-line px-3.5 text-sm font-medium whitespace-nowrap text-muted transition-colors hover:border-navy/40 hover:bg-page hover:text-navy active:bg-page"
    >
      Sign out
    </button>
  );
}
