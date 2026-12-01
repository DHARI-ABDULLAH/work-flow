import { findRole, type RoleId } from "@/lib/roles";

const PATHS: Record<RoleId, React.ReactNode> = {
  // Operator: a gauge on a control panel.
  operator: (
    <>
      <path d="M4.5 17a8 8 0 1 1 15 0" />
      <path d="M12 13l3.2-3.6" />
      <path d="M6 20.5h12" />
    </>
  ),
  // Engineer: a wrench.
  engineer: (
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  ),
  // Store Keeper: a box.
  store_keeper: (
    <>
      <path d="M4 8l8-4 8 4v8l-8 4-8-4z" />
      <path d="M4 8l8 4 8-4M12 12v8" />
    </>
  ),
};

/** The icon of a role, white in a circle of the role's own colour. */
export function RoleIcon({ role }: { role: RoleId }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: findRole(role)?.colour }}
      className="flex size-12 shrink-0 items-center justify-center rounded-full text-white"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {PATHS[role]}
      </svg>
    </span>
  );
}
