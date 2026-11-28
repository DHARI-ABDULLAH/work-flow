import type { RoleId } from "./roles";

export type NavIcon = "work" | "new" | "equipment" | "stock" | "advisor";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Pages that are not built yet are shown dimmed and cannot be tapped. */
  ready: boolean;
};

const MY_WORK: NavItem = { href: "/work", label: "My work", icon: "work", ready: true };
const NEW_REQUEST: NavItem = { href: "/new", label: "New", icon: "new", ready: true };
const EQUIPMENT: NavItem = { href: "/equipment", label: "Equipment", icon: "equipment", ready: false };
const STOCK: NavItem = { href: "/stock", label: "Stock", icon: "stock", ready: true };
const ADVISOR: NavItem = { href: "/advisor", label: "Advisor", icon: "advisor", ready: false };

/** Bottom navigation per role (project brief, section 8). */
export const NAV: Record<RoleId, NavItem[]> = {
  operator: [MY_WORK, NEW_REQUEST, EQUIPMENT, ADVISOR],
  engineer: [MY_WORK, EQUIPMENT, STOCK, ADVISOR],
  store_keeper: [MY_WORK, STOCK, ADVISOR],
};
