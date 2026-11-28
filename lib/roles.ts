/** The three roles. One demo user each, no passwords. */
export const ROLES = [
  {
    id: "operator",
    name: "Operator",
    department: "Operations",
    summary: "Raise a request and confirm back in service",
  },
  {
    id: "engineer",
    name: "Engineer",
    department: "Maintenance",
    summary: "Inspect, repair and request spare parts",
  },
  {
    id: "store_keeper",
    name: "Store Keeper",
    department: "Store",
    summary: "Reserve, order and send spare parts",
  },
] as const;

export type Role = (typeof ROLES)[number];
export type RoleId = Role["id"];

export function findRole(id: string | null | undefined): Role | null {
  return ROLES.find((role) => role.id === id) ?? null;
}
