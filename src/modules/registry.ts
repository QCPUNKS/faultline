import type { ModuleId, ViewMode } from "../domain/types";

export interface ModuleDescriptor {
  id: ModuleId;
  code: string;
  title: string;
  subtitle: string;
  glyph: string;
  accentVar: string;
  supportedViews: ViewMode[];
  defaultFilterCategory?: string;
  shortcut: string;
  description: string;
}

/**
 * Typed module registry.
 * Adding a new module requires only registering a descriptor here—no navigation rewrite.
 */
export const MODULE_REGISTRY: ModuleDescriptor[] = [
  {
    id: "explorer",
    code: "CORE",
    title: "EXPLORER",
    subtitle: "Property & Unit Topology",
    glyph: "◈",
    accentVar: "var(--fl-accent)",
    supportedViews: ["graph", "cards", "list"],
    shortcut: "1",
    description:
      "Canonical hierarchy navigator across properties, buildings, units, rooms, component groups, tracked instances, and issues.",
  },
  {
    id: "repair",
    code: "RE:PAIR",
    title: "RE:PAIR",
    subtitle: "Repairs & Diagnostics",
    glyph: "⚡",
    accentVar: "var(--fl-danger)",
    supportedViews: ["cards", "list", "graph"],
    shortcut: "2",
    description:
      "Active fault triage, issue diagnostics, priority queue, and resolution tracking linked directly to canonical components.",
  },
  {
    id: "rebuild",
    code: "RE:BUILD",
    title: "RE:BUILD",
    subtitle: "Unit Turnovers",
    glyph: "▣",
    accentVar: "var(--fl-cat-hvac)",
    supportedViews: ["cards", "list", "graph"],
    shortcut: "3",
    description:
      "Vacant units, turnover readiness stages, occupancy duration tracking, and composition templates.",
  },
  {
    id: "rewire",
    code: "RE:WIRE",
    title: "RE:WIRE",
    subtitle: "Electrical Systems",
    glyph: "⌘",
    accentVar: "var(--fl-cat-electrical)",
    supportedViews: ["graph", "cards", "list"],
    defaultFilterCategory: "electrical",
    shortcut: "4",
    description:
      "Focused lens over outlets, GFCI protection, breakers, smoke/CO alarms, solar arrays, and low-voltage Schlage assemblies.",
  },
  {
    id: "restock",
    code: "RE:STOCK",
    title: "RE:STOCK",
    subtitle: "Inventory & Spares",
    glyph: "⊞",
    accentVar: "var(--fl-cat-appliances)",
    supportedViews: ["list", "cards"],
    shortcut: "5",
    description:
      "Component demand rollups across surveyed units and reorder-ready spare tracking (expanded after vertical slice).",
  },
  {
    id: "recall",
    code: "RE:CALL",
    title: "RE:CALL",
    subtitle: "Progress Journal",
    glyph: "◎",
    accentVar: "var(--fl-cat-lighting)",
    supportedViews: ["list"],
    shortcut: "6",
    description:
      "Automatic session activity log capturing every edit, occupancy change, and issue resolution so you never lose your place.",
  },
];

export function getModuleDescriptor(id: ModuleId): ModuleDescriptor {
  return MODULE_REGISTRY.find((m) => m.id === id) ?? MODULE_REGISTRY[0];
}
