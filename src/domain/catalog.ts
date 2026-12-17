import type {
  ComponentCategory,
  ConditionState,
  IssuePriority,
  IssueStatus,
  OccupancyState,
  ReadinessState,
  RoomType,
} from "./types";

export interface CatalogItemSpec {
  category: ComponentCategory;
  functionalType: string;
  label: string;
  defaultAttributes?: Record<string, string | number | boolean>;
  subtypeOptions?: string[];
  notesHint?: string;
}

export interface CategoryMeta {
  id: string;
  label: string;
  shortCode: string;
  glyph: string;
  tokenVar: string;
  softVar: string;
  deepVar: string;
}

export const CATEGORY_META: Record<string, CategoryMeta> = {
  electrical: {
    id: "electrical",
    label: "Electrical",
    shortCode: "ELC",
    glyph: "⚡",
    tokenVar: "var(--fl-cat-electrical)",
    softVar: "var(--fl-cat-electrical-soft)",
    deepVar: "var(--fl-cat-electrical-deep)",
  },
  lighting: {
    id: "lighting",
    label: "Lighting",
    shortCode: "LGT",
    glyph: "✦",
    tokenVar: "var(--fl-cat-lighting)",
    softVar: "var(--fl-cat-lighting-soft)",
    deepVar: "var(--fl-cat-lighting-deep)",
  },
  plumbing: {
    id: "plumbing",
    label: "Plumbing",
    shortCode: "PLB",
    glyph: "◈",
    tokenVar: "var(--fl-cat-plumbing)",
    softVar: "var(--fl-cat-plumbing-soft)",
    deepVar: "var(--fl-cat-plumbing-deep)",
  },
  appliances: {
    id: "appliances",
    label: "Appliances",
    shortCode: "APP",
    glyph: "▣",
    tokenVar: "var(--fl-cat-appliances)",
    softVar: "var(--fl-cat-appliances-soft)",
    deepVar: "var(--fl-cat-appliances-deep)",
  },
  hvac: {
    id: "hvac",
    label: "HVAC / Ventilation",
    shortCode: "HVC",
    glyph: "◎",
    tokenVar: "var(--fl-cat-hvac)",
    softVar: "var(--fl-cat-hvac-soft)",
    deepVar: "var(--fl-cat-hvac-deep)",
  },
  doors_hardware: {
    id: "doors_hardware",
    label: "Doors & Hardware",
    shortCode: "HDW",
    glyph: "◫",
    tokenVar: "var(--fl-cat-hardware)",
    softVar: "var(--fl-cat-hardware-soft)",
    deepVar: "var(--fl-cat-hardware-deep)",
  },
  windows: {
    id: "windows",
    label: "Windows",
    shortCode: "WIN",
    glyph: "⊞",
    tokenVar: "var(--fl-cat-windows)",
    softVar: "var(--fl-cat-windows-soft)",
    deepVar: "var(--fl-cat-windows-deep)",
  },
  interior: {
    id: "interior",
    label: "Interior & Systems",
    shortCode: "INT",
    glyph: "▤",
    tokenVar: "var(--fl-cat-interior)",
    softVar: "var(--fl-cat-interior-soft)",
    deepVar: "var(--fl-cat-interior-deep)",
  },
};

export function getCategoryMeta(category: string): CategoryMeta {
  const key = category.toLowerCase();
  if (CATEGORY_META[key]) {
    return CATEGORY_META[key];
  }
  return {
    id: category,
    label: category,
    shortCode: category.slice(0, 3).toUpperCase() || "CST",
    glyph: "◇",
    tokenVar: "var(--fl-cat-custom)",
    softVar: "var(--fl-cat-custom-soft)",
    deepVar: "var(--fl-cat-custom-deep)",
  };
}

export const INITIAL_COMPONENT_CATALOG: CatalogItemSpec[] = [
  // Electrical Components
  {
    category: "electrical",
    functionalType: "standard_outlet",
    label: "Standard Outlet",
    subtypeOptions: ["15A Duplex", "20A Duplex", "Tamper-Resistant"],
  },
  {
    category: "electrical",
    functionalType: "gfci_outlet",
    label: "GFCI Outlet",
    subtypeOptions: ["15A GFCI", "20A GFCI"],
  },
  {
    category: "electrical",
    functionalType: "usb_outlet",
    label: "USB Outlet",
    subtypeOptions: ["USB-A/C", "Dual USB-C"],
  },
  {
    category: "electrical",
    functionalType: "switch",
    label: "Switch",
    subtypeOptions: ["Single-Pole", "Three-Way", "Dimmer"],
  },
  {
    category: "electrical",
    functionalType: "breaker_panel",
    label: "Breaker / Panel",
    subtypeOptions: ["100A Subpanel", "200A Main", "AFCI/GFCI Breaker"],
  },
  {
    category: "electrical",
    functionalType: "smoke_co_alarm",
    label: "Smoke / CO Alarm",
    subtypeOptions: ["Hardwired Combo", "Battery Smoke", "CO Detector"],
  },
  // Lighting Fixtures
  {
    category: "lighting",
    functionalType: "ceiling_light",
    label: "Ceiling Light",
    subtypeOptions: ["Flush Mount LED", "Semi-Flush"],
  },
  {
    category: "lighting",
    functionalType: "recessed_light",
    label: "Recessed Light",
    subtypeOptions: ["4-inch LED", "6-inch LED"],
  },
  {
    category: "lighting",
    functionalType: "pendant_light",
    label: "Pendant Light",
  },
  {
    category: "lighting",
    functionalType: "vanity_light",
    label: "Vanity Light",
  },
  {
    category: "lighting",
    functionalType: "wall_light",
    label: "Wall Sconce / Light",
  },
  {
    category: "lighting",
    functionalType: "ceiling_fan",
    label: "Ceiling Fan",
    subtypeOptions: ["With Light", "Without Light"],
  },
  // Appliances (Everything is Electrical by default) Stove is baked in already.
  {
    category: "appliances",
    functionalType: "range_oven",
    label: "Range / Oven / Cooktop",
    defaultAttributes: { fuelType: "electric" },
    subtypeOptions: ["Electric Coil", "Electric Smooth-Top", "Induction", "Gas", "Unknown"],
  },
  {
    category: "appliances",
    functionalType: "refrigerator",
    label: "Refrigerator",
    subtypeOptions: ["Top Freezer", "Bottom Freezer", "French Door"],
  },
  {
    category: "appliances",
    functionalType: "dishwasher",
    label: "Dishwasher",
  },
  {
    category: "appliances",
    functionalType: "microwave",
    label: "Microwave",
    subtypeOptions: ["Over-the-Range", "Countertop", "Built-in"],
  },
  {
    category: "appliances",
    functionalType: "disposal",
    label: "Garbage Disposal",
  },
  {
    category: "appliances",
    functionalType: "washer",
    label: "Washer",
  },
  {
    category: "appliances",
    functionalType: "dryer",
    label: "Dryer",
    defaultAttributes: { fuelType: "electric" },
    subtypeOptions: ["Electric", "Gas", "Ventless"],
  },
  // Plumbing (Excluding Deep interior)
  {
    category: "plumbing",
    functionalType: "sink",
    label: "Sink",
    subtypeOptions: ["Double Basin Stainless", "Single Basin", "Vanity"],
  },
  {
    category: "plumbing",
    functionalType: "faucet",
    label: "Faucet",
    subtypeOptions: ["Pull-Down Spray", "Centerset", "Single Handle"],
  },
  {
    category: "plumbing",
    functionalType: "toilet",
    label: "Toilet",
  },
  {
    category: "plumbing",
    functionalType: "tub_shower",
    label: "Tub / Shower",
    subtypeOptions: ["Tub/Shower Combo", "Walk-In Shower"],
  },
  {
    category: "plumbing",
    functionalType: "shutoff_valve",
    label: "Shutoff Valve",
    subtypeOptions: ["Quarter-Turn", "Multi-Turn"],
  },
  {
    category: "plumbing",
    functionalType: "drain",
    label: "Drain / P-Trap",
  },
  {
    category: "plumbing",
    functionalType: "water_heater",
    label: "Water Heater",
    defaultAttributes: { fuelType: "electric" },
  },
  // HVAC / Ventilation (LG central air wall mounts for both heat & AC)
  {
    category: "hvac",
    functionalType: "lg_wall_mount_hvac",
    label: "LG Central Air Wall Mount (Heat/AC)",
    defaultAttributes: { mode: "heat_and_ac", hardwareFamily: "LG Wall Mount" },
    subtypeOptions: ["9k BTU Wall Mount", "12k BTU Wall Mount", "18k BTU Wall Mount"],
  },
  {
    category: "hvac",
    functionalType: "thermostat",
    label: "Thermostat / Wall Controller",
  },
  {
    category: "hvac",
    functionalType: "bath_exhaust_fan",
    label: "Bathroom Exhaust Fan",
  },
  {
    category: "hvac",
    functionalType: "range_hood",
    label: "Range Hood",
  },
  {
    category: "hvac",
    functionalType: "vent_filter",
    label: "Vent / Air Filter",
  },
  // Doors / Hardware / Locks
  {
    category: "doors_hardware",
    functionalType: "entry_door", 
    label: "Entry Door",
  },
  {
    category: "doors_hardware",
    functionalType: "interior_door",
    label: "Interior / Closet Door",
    subtypeOptions: ["Hollow Core", "Solid Core", "Bifold Closet", "Sliding"],
  },
  {
    category: "doors_hardware",
    functionalType: "schlage_deadbolt_system",
    label: "Schlage Deadbolt & Voltage System",
    defaultAttributes: { system: "Schlage Low-Voltage / Deadbolt" },
    subtypeOptions: ["Electronic Deadbolt", "Mechanical Deadbolt", "Voltage Controller"],
  },
  {
    category: "doors_hardware",
    functionalType: "door_hardware",
    label: "Handles / Hinges / Closers / Stops",
  },
  // Windows
  {
    category: "windows",
    functionalType: "window_assembly",
    label: "Window Assembly",
    subtypeOptions: ["Double-Hung", "Slider", "Casement"],
  },
  {
    category: "windows",
    functionalType: "window_screen",
    label: "Window Screen",
  },
  {
    category: "windows",
    functionalType: "blinds",
    label: "Blinds / Shades",
  },
  {
    category: "windows",
    functionalType: "window_latch",
    label: "Window Latch",
  },
  // Interior & Site Infrastructure
  {
    category: "interior",
    functionalType: "flooring",
    label: "Flooring",
    subtypeOptions: ["LVP", "Tile", "Carpet"],
  },
  {
    category: "interior",
    functionalType: "walls_ceilings",
    label: "Walls & Ceilings",
  },
  {
    category: "interior",
    functionalType: "cabinets_countertops",
    label: "Cabinets / Countertops / Shelving",
  },
  {
    category: "interior",
    functionalType: "solar_panel_array",
    label: "Solar Panels",
    subtypeOptions: ["Roof Module", "Inverter / Monitor"],
  },
  {
    category: "interior",
    functionalType: "quantum_fiber_router",
    label: "Quantum Fiber Optics Router",
    defaultAttributes: { providerHardware: "Quantum Fiber ONT/Router" },
    subtypeOptions: ["SmartNID ONT", "Wi-Fi Pod / Router"],
  },
];

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  kitchen: "Kitchen",
  living: "Living Area",
  bedroom: "Bedroom",
  bathroom: "Full Bath",
  half_bath: "Half Bath",
  hallway: "Hallway",
  laundry: "Laundry",
  utility: "Utility / Closet",
  exterior: "Exterior / Balcony",
  common_corridor: "Common Corridor",
  mechanical: "Mechanical Room",
  custom: "Custom Room",
};

export const OCCUPANCY_LABELS: Record<OccupancyState, string> = {
  unknown: "Unknown",
  vacant: "Vacant",
  occupied: "Occupied",
};

export const READINESS_LABELS: Record<ReadinessState, string> = {
  unknown: "Unknown",
  ready: "Ready",
  turnover: "Turnover",
  not_ready: "Not Ready",
};

export const CONDITION_LABELS: Record<ConditionState, string> = {
  unknown: "Unknown",
  good: "Good",
  needs_attention: "Needs Attention",
  faulty: "Faulty",
  out_of_service: "Out of Service",
};

export const PRIORITY_LABELS: Record<IssuePriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  resolved: "Resolved",
};

export function formatFunctionalType(functionalType: string): string {
  const match = INITIAL_COMPONENT_CATALOG.find(
    (item) => item.functionalType === functionalType
  );
  if (match) return match.label;
  return functionalType
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
