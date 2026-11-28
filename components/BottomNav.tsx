"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavIcon, NavItem } from "@/lib/nav";

const ICONS: Record<NavIcon, React.ReactNode> = {
  work: (
    <>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  new: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  equipment: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </>
  ),
  stock: (
    <>
      <path d="M4 8l8-4 8 4v8l-8 4-8-4z" />
      <path d="M4 8l8 4 8-4M12 12v8" />
    </>
  ),
  advisor: (
    <>
      <path d="M12 4l1.8 4.7L18.5 10l-4.7 1.3L12 16l-1.8-4.7L5.5 10l4.7-1.3z" />
      <path d="M18.5 15.5v4M16.5 17.5h4" />
    </>
  ),
};

function Icon({ name, active }: { name: NavIcon; active: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </svg>
  );
}

/** A request page belongs to My work, so that tab stays selected there. */
function isActive(href: string, pathname: string): boolean {
  if (href === "/work") return pathname.startsWith("/work") || pathname.startsWith("/requests");
  return pathname.startsWith(href);
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const cell = "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs";

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex w-full max-w-md">
        {items.map((item) => {
          const active = isActive(item.href, pathname);
          return (
            <li key={item.href} className="flex flex-1">
              {item.ready ? (
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`${cell} transition-colors ${active ? "font-semibold text-navy" : "text-muted"}`}
                >
                  {active ? (
                    <span aria-hidden="true" className="absolute top-0 h-0.5 w-10 rounded-full bg-navy" />
                  ) : null}
                  <span
                    className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? "bg-navy/10" : ""}`}
                  >
                    <Icon name={item.icon} active={active} />
                  </span>
                  {item.label}
                </Link>
              ) : (
                <span aria-disabled="true" className={`${cell} text-muted/40`}>
                  <span className="flex h-8 w-14 items-center justify-center">
                    <Icon name={item.icon} active={false} />
                  </span>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
