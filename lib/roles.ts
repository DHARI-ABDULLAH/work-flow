/** The three roles. One demo user each, no passwords. `colour` is the role's quiet accent (a CSS variable). */
export const ROLES = [
  {
    id: "operator",
    name: "Operator",
    department: "Operations",
    summary: "Raise a request and confirm back in service",
    colour: "var(--color-role-operator)",
  },
  {
    id: "engineer",
    name: "Engineer",
    department: "Maintenance",
    summary: "Inspect, repair and request spare parts",
    colour: "var(--color-role-engineer)",
  },
  {
    id: "store_keeper",
    name: "Store Keeper",
    department: "Store",
    summary: "Reserve, order and send spare parts",
    colour: "var(--color-role-store-keeper)",
  },
] as const;

export type Role = (typeof ROLES)[number];
export type RoleId = Role["id"];

export function findRole(id: string | null | undefined): Role | null {
  return ROLES.find((role) => role.id === id) ?? null;
}
