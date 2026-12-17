import type {
  BuildingRecord,
  CanonicalDataset,
  ComponentGroupRecord,
  ComponentInstanceRecord,
  DatasetTier,
  IssueRecord,
  OccupancyTransitionRecord,
  PropertyRecord,
  RecallLogEntry,
  RoomRecord,
  UnitRecord,
  UnitTemplateRecord,
} from "./types";

const BASE_TIME = "2026-11-15T10:00:00.000Z";

export const SYNTHETIC_TEMPLATES: UnitTemplateRecord[] = [
  {
    id: "tpl-2br-15ba",
    name: "2BR / 1.5BA Standard Electric",
    description:
      "Standard two-bedroom layout with electric range, LG central air wall mounts, Quantum Fiber ONT, and Schlage deadbolt.",
    bedroomCount: 2,
    bathroomCount: 1.5,
    rooms: [
      {
        roomType: "kitchen",
        label: "Kitchen",
        groups: [
          {
            category: "electrical",
            functionalType: "standard_outlet",
            subtype: "15A Duplex",
            totalQuantity: 4,
          },
          {
            category: "electrical",
            functionalType: "gfci_outlet",
            subtype: "20A GFCI",
            totalQuantity: 2,
          },
          {
            category: "appliances",
            functionalType: "range_oven",
            subtype: "Electric Smooth-Top",
            totalQuantity: 1,
            attributes: { fuelType: "electric" },
          },
          {
            category: "appliances",
            functionalType: "refrigerator",
            totalQuantity: 1,
          },
          {
            category: "plumbing",
            functionalType: "sink",
            subtype: "Double Basin Stainless",
            totalQuantity: 1,
          },
        ],
      },
      {
        roomType: "living",
        label: "Living Area",
        groups: [
          {
            category: "hvac",
            functionalType: "lg_wall_mount_hvac",
            subtype: "12k BTU Wall Mount",
            totalQuantity: 1,
            attributes: { mode: "heat_and_ac", hardwareFamily: "LG Wall Mount" },
          },
          {
            category: "interior",
            functionalType: "quantum_fiber_router",
            subtype: "SmartNID ONT",
            totalQuantity: 1,
          },
          {
            category: "doors_hardware",
            functionalType: "schlage_deadbolt_system",
            subtype: "Electronic Deadbolt",
            totalQuantity: 1,
          },
        ],
      },
      {
        roomType: "bedroom",
        label: "Primary Bedroom",
        groups: [
          { category: "electrical", functionalType: "standard_outlet", totalQuantity: 4 },
          { category: "lighting", functionalType: "ceiling_fan", subtype: "With Light", totalQuantity: 1 },
        ],
      },
      {
        roomType: "bedroom",
        label: "Bedroom 2",
        groups: [
          { category: "electrical", functionalType: "standard_outlet", totalQuantity: 3 },
          { category: "lighting", functionalType: "ceiling_light", totalQuantity: 1 },
        ],
      },
      {
        roomType: "bathroom",
        label: "Full Bath",
        groups: [
          { category: "electrical", functionalType: "gfci_outlet", totalQuantity: 1 },
          { category: "plumbing", functionalType: "toilet", totalQuantity: 1 },
          { category: "plumbing", functionalType: "tub_shower", totalQuantity: 1 },
          { category: "hvac", functionalType: "bath_exhaust_fan", totalQuantity: 1 },
        ],
      },
      {
        roomType: "half_bath",
        label: "Half Bath",
        groups: [
          { category: "electrical", functionalType: "gfci_outlet", totalQuantity: 1 },
          { category: "plumbing", functionalType: "toilet", totalQuantity: 1 },
          { category: "plumbing", functionalType: "sink", subtype: "Vanity", totalQuantity: 1 },
        ],
      },
    ],
  },
  {
    id: "tpl-1br-1ba",
    name: "1BR / 1BA Compact Core",
    description: "One-bedroom layout with electric range, LG wall mount HVAC, and entry Schlage deadbolt.",
    bedroomCount: 1,
    bathroomCount: 1,
    rooms: [
      {
        roomType: "kitchen",
        label: "Kitchen",
        groups: [
          { category: "electrical", functionalType: "gfci_outlet", totalQuantity: 2 },
          {
            category: "appliances",
            functionalType: "range_oven",
            subtype: "Electric Coil",
            totalQuantity: 1,
            attributes: { fuelType: "electric" },
          },
          { category: "appliances", functionalType: "refrigerator", totalQuantity: 1 },
        ],
      },
      {
        roomType: "living",
        label: "Living Area",
        groups: [
          {
            category: "hvac",
            functionalType: "lg_wall_mount_hvac",
            subtype: "9k BTU Wall Mount",
            totalQuantity: 1,
            attributes: { mode: "heat_and_ac" },
          },
          { category: "doors_hardware", functionalType: "schlage_deadbolt_system", totalQuantity: 1 },
        ],
      },
      {
        roomType: "bedroom",
        label: "Bedroom 1",
        groups: [{ category: "electrical", functionalType: "standard_outlet", totalQuantity: 4 }],
      },
      {
        roomType: "bathroom",
        label: "Full Bath",
        groups: [
          { category: "plumbing", functionalType: "toilet", totalQuantity: 1 },
          { category: "plumbing", functionalType: "tub_shower", totalQuantity: 1 },
        ],
      },
    ],
  },
];

export function createWalkthroughDataset(): CanonicalDataset {
  const properties: PropertyRecord[] = [
    {
      id: "prop-solstice",
      name: "Solstice Ridge Complex",
      code: "SR-01",
      notes: "Synthetic V3 reference property for FAULT//LINE vertical slice walkthrough.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ];

  const buildings: BuildingRecord[] = [
    {
      id: "bldg-north",
      propertyId: "prop-solstice",
      name: "Building A — North Core",
      code: "BLDG-A",
      floors: 3,
      notes: "Solar-equipped rooftop array feeding main distribution panels.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "bldg-south",
      propertyId: "prop-solstice",
      name: "Building B — South Wing",
      code: "BLDG-B",
      floors: 3,
      notes: "Demonstrates cross-building duplicate unit label support (e.g. Unit 203 in both wings).",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ];

  const units: UnitRecord[] = [
    {
      id: "unit-a-203",
      propertyId: "prop-solstice",
      buildingId: "bldg-north",
      kind: "unit",
      label: "203",
      floor: "2",
      bedroomCount: 2,
      bathroomCount: 1.5,
      readiness: "ready",
      templateRef: "tpl-2br-15ba",
      notes: "Core V3 walkthrough unit. Kitchen counter outlets surveyed; LG wall mount serviced last fall.",
      createdAt: "2026-06-01T09:00:00.000Z",
      updatedAt: "2026-12-06T16:15:00.000Z",
    },
    {
      id: "unit-a-104",
      propertyId: "prop-solstice",
      buildingId: "bldg-north",
      kind: "unit",
      label: "104",
      floor: "1",
      bedroomCount: 1,
      bathroomCount: 1,
      readiness: "turnover",
      templateRef: "tpl-1br-1ba",
      notes: "In turnover: repaint complete, pending GFCI swap and Schlage voltage battery check.",
      createdAt: "2026-06-01T09:00:00.000Z",
      updatedAt: "2026-12-07T11:30:00.000Z",
    },
    {
      id: "unit-a-305",
      propertyId: "prop-solstice",
      buildingId: "bldg-north",
      kind: "unit",
      label: "305A",
      floor: "3",
      bedroomCount: 2,
      bathroomCount: 2,
      readiness: "ready",
      notes: "Top-floor corner layout with rooftop solar monitoring conduit.",
      createdAt: "2026-06-01T09:00:00.000Z",
      updatedAt: "2026-12-02T14:20:00.000Z",
    },
    {
      id: "unit-a-mech",
      propertyId: "prop-solstice",
      buildingId: "bldg-north",
      kind: "common_area",
      label: "East Mechanical Corridor",
      floor: "1",
      bedroomCount: null,
      bathroomCount: null,
      readiness: "ready",
      notes: "Common infrastructure: solar inverter bank, Quantum Fiber distribution trunk, emergency lighting.",
      createdAt: "2026-06-01T09:00:00.000Z",
      updatedAt: "2026-12-04T08:40:00.000Z",
    },
    {
      id: "unit-b-203",
      propertyId: "prop-solstice",
      buildingId: "bldg-south",
      kind: "unit",
      label: "203",
      floor: "2",
      bedroomCount: 1,
      bathroomCount: 1,
      readiness: "not_ready",
      notes: "Building B Unit 203 (independent from Building A Unit 203). Pending LG wall mount drain line clearing.",
      createdAt: "2026-06-01T09:00:00.000Z",
      updatedAt: "2026-12-05T19:00:00.000Z",
    },
    {
      id: "unit-b-101",
      propertyId: "prop-solstice",
      buildingId: "bldg-south",
      kind: "unit",
      label: "101",
      floor: "1",
      bedroomCount: 2,
      bathroomCount: 1,
      readiness: "unknown",
      notes: "Counts entered before room survey — pending full room walkthrough.",
      createdAt: "2026-06-01T09:00:00.000Z",
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
  ];

  const rooms: RoomRecord[] = [
    // Unit 203 (Building A)
    {
      id: "room-203-kitchen",
      unitId: "unit-a-203",
      roomType: "kitchen",
      label: "Kitchen",
      notes: "Galley layout with east backsplash circuit on 20A GFCI.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "room-203-living",
      unitId: "unit-a-203",
      roomType: "living",
      label: "Living Area",
      notes: "Houses LG wall mount heat/AC head unit and Quantum Fiber SmartNID.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "room-203-bed1",
      unitId: "unit-a-203",
      roomType: "bedroom",
      label: "Primary Bedroom",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "room-203-bed2",
      unitId: "unit-a-203",
      roomType: "bedroom",
      label: "Bedroom 2",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "room-203-bath1",
      unitId: "unit-a-203",
      roomType: "bathroom",
      label: "Main Bath",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "room-203-bath2",
      unitId: "unit-a-203",
      roomType: "half_bath",
      label: "Powder Half Bath",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Unit 104 (Building A)
    {
      id: "room-104-kitchen",
      unitId: "unit-a-104",
      roomType: "kitchen",
      label: "Kitchen",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "room-104-living",
      unitId: "unit-a-104",
      roomType: "living",
      label: "Living Area",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Unit 305A (Building A)
    {
      id: "room-305-living",
      unitId: "unit-a-305",
      roomType: "living",
      label: "Living Area",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Common Area
    {
      id: "room-mech-core",
      unitId: "unit-a-mech",
      roomType: "mechanical",
      label: "Inverter & Fiber Bay",
      notes: "Primary low-voltage and solar monitoring wall.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Building B Unit 203
    {
      id: "room-b203-living",
      unitId: "unit-b-203",
      roomType: "living",
      label: "Living Area",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ];

  const componentGroups: ComponentGroupRecord[] = [
    // Unit 203 Kitchen
    {
      id: "grp-203-kit-gfci",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      category: "electrical",
      functionalType: "gfci_outlet",
      subtype: "20A GFCI",
      totalQuantity: 2,
      attributes: { amperage: 20, protectedCircuit: "Backsplash East" },
      condition: "needs_attention",
      lastInspectedAt: "2026-12-06T15:40:00.000Z",
      notes: "Two counter GFCI outlets; sink-side receptacle individually tracked.",
      createdAt: BASE_TIME,
      updatedAt: "2026-12-06T15:40:00.000Z",
    },
    {
      id: "grp-203-kit-std",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      category: "electrical",
      functionalType: "standard_outlet",
      subtype: "15A Duplex",
      totalQuantity: 4,
      attributes: { amperage: 15 },
      condition: "good",
      lastInspectedAt: "2026-11-20T10:00:00.000Z",
      notes: "Island & refrigerator wall receptacles.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "grp-203-kit-range",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      category: "appliances",
      functionalType: "range_oven",
      subtype: "Electric Smooth-Top",
      totalQuantity: 1,
      attributes: { fuelType: "electric", voltage: "240V" },
      condition: "good",
      notes: "Electric default range; burners tested even.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "grp-203-kit-sink",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      category: "plumbing",
      functionalType: "sink",
      subtype: "Double Basin Stainless",
      totalQuantity: 1,
      attributes: {},
      condition: "good",
      notes: "Quarter-turn angle stops verified dry.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "grp-203-kit-light",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      category: "lighting",
      functionalType: "recessed_light",
      subtype: "6-inch LED",
      totalQuantity: 4,
      attributes: { colorTempK: 3000 },
      condition: "good",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Unit 203 Living
    {
      id: "grp-203-liv-hvac",
      unitId: "unit-a-203",
      roomId: "room-203-living",
      category: "hvac",
      functionalType: "lg_wall_mount_hvac",
      subtype: "12k BTU Wall Mount",
      totalQuantity: 1,
      attributes: { mode: "heat_and_ac", hardwareFamily: "LG Wall Mount" },
      condition: "good",
      lastInspectedAt: "2026-11-18T14:00:00.000Z",
      notes: "LG central air wall mount servicing both heat and AC. Filters rinsed Nov 18.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "grp-203-liv-lock",
      unitId: "unit-a-203",
      roomId: "room-203-living",
      category: "doors_hardware",
      functionalType: "schlage_deadbolt_system",
      subtype: "Electronic Deadbolt",
      totalQuantity: 1,
      attributes: { system: "Schlage Deadbolt & Voltage System" },
      condition: "good",
      notes: "Entry door Schlage assembly; battery telemetry green.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "grp-203-liv-router",
      unitId: "unit-a-203",
      roomId: "room-203-living",
      category: "interior",
      functionalType: "quantum_fiber_router",
      subtype: "SmartNID ONT",
      totalQuantity: 1,
      attributes: { fiberLink: "active" },
      condition: "good",
      notes: "Mounted inside low-voltage enclosure on west wall.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Unit 203 Bedrooms & Baths
    {
      id: "grp-203-bed1-outlets",
      unitId: "unit-a-203",
      roomId: "room-203-bed1",
      category: "electrical",
      functionalType: "standard_outlet",
      totalQuantity: null, // Intentionally UNKNOWN (distinct from 0!)
      attributes: {},
      condition: "unknown",
      notes: "Count not yet surveyed (unknown ≠ zero).",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: "grp-203-bath1-fan",
      unitId: "unit-a-203",
      roomId: "room-203-bath1",
      category: "hvac",
      functionalType: "bath_exhaust_fan",
      totalQuantity: 1,
      attributes: { cfm: 80 },
      condition: "good",
      notes: "",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Unit 104
    {
      id: "grp-104-kit-gfci",
      unitId: "unit-a-104",
      roomId: "room-104-kitchen",
      category: "electrical",
      functionalType: "gfci_outlet",
      subtype: "20A GFCI",
      totalQuantity: 2,
      attributes: {},
      condition: "faulty",
      notes: "Reset button jammed during turnover check.",
      createdAt: BASE_TIME,
      updatedAt: "2026-12-07T11:30:00.000Z",
    },
    {
      id: "grp-104-liv-lock",
      unitId: "unit-a-104",
      roomId: "room-104-living",
      category: "doors_hardware",
      functionalType: "schlage_deadbolt_system",
      subtype: "Electronic Deadbolt",
      totalQuantity: 1,
      attributes: {},
      condition: "needs_attention",
      notes: "Voltage harness cover loose.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Common Area Mechanical
    {
      id: "grp-mech-solar",
      unitId: "unit-a-mech",
      roomId: "room-mech-core",
      category: "interior",
      functionalType: "solar_panel_array",
      subtype: "Inverter / Monitor",
      totalQuantity: 2,
      attributes: { arrayZone: "North Roof" },
      condition: "good",
      notes: "Dual string inverters nominal.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Building B Unit 203
    {
      id: "grp-b203-hvac",
      unitId: "unit-b-203",
      roomId: "room-b203-living",
      category: "hvac",
      functionalType: "lg_wall_mount_hvac",
      subtype: "9k BTU Wall Mount",
      totalQuantity: 1,
      attributes: { mode: "heat_and_ac" },
      condition: "faulty",
      notes: "Condensate drip observed below right housing.",
      createdAt: BASE_TIME,
      updatedAt: "2026-12-05T19:00:00.000Z",
    },
  ];

  const componentInstances: ComponentInstanceRecord[] = [
    {
      id: "inst-203-sink-gfci",
      groupId: "grp-203-kit-gfci",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      locationLabel: "Kitchen outlet beside sink",
      condition: "faulty",
      lastInspectedAt: "2026-12-06T15:40:00.000Z",
      notes: "Trips intermittently when kettle runs; test/reset latch feels soft.",
      createdAt: "2026-12-06T15:40:00.000Z",
      updatedAt: "2026-12-06T15:40:00.000Z",
    },
  ];

  const occupancyTransitions: OccupancyTransitionRecord[] = [
    // Unit 203 rich history
    {
      id: "occ-203-1",
      unitId: "unit-a-203",
      status: "vacant",
      effectiveAt: "2026-08-01T12:00:00.000Z",
      recordedAt: "2026-08-01T12:30:00.000Z",
      note: "Turnover completed after summer move-out.",
    },
    {
      id: "occ-203-2",
      unitId: "unit-a-203",
      status: "occupied",
      effectiveAt: "2026-08-18T16:00:00.000Z",
      recordedAt: "2026-08-18T17:05:00.000Z",
      note: "Occupied after walkthrough sign-off.",
    },
    // Unit 104 vacant for turnover
    {
      id: "occ-104-1",
      unitId: "unit-a-104",
      status: "occupied",
      effectiveAt: "2026-03-01T12:00:00.000Z",
      recordedAt: "2026-03-01T12:00:00.000Z",
      note: "Prior occupancy baseline.",
    },
    {
      id: "occ-104-2",
      unitId: "unit-a-104",
      status: "vacant",
      effectiveAt: "2026-11-24T15:00:00.000Z",
      recordedAt: "2026-11-24T16:10:00.000Z",
      note: "Vacated; entered RE:BUILD turnover queue.",
    },
    // Unit 305A occupied
    {
      id: "occ-305-1",
      unitId: "unit-a-305",
      status: "occupied",
      effectiveAt: "2026-05-10T12:00:00.000Z",
      recordedAt: "2026-05-10T12:00:00.000Z",
    },
    // Building B Unit 203 vacant
    {
      id: "occ-b203-1",
      unitId: "unit-b-203",
      status: "vacant",
      effectiveAt: "2026-12-01T10:00:00.000Z",
      recordedAt: "2026-12-01T10:15:00.000Z",
      note: "Holding vacancy until LG wall mount condensate line is cleared.",
    },
  ];

  const issues: IssueRecord[] = [
    {
      id: "iss-203-gfci-1",
      unitId: "unit-a-203",
      roomId: "room-203-kitchen",
      groupId: "grp-203-kit-gfci",
      instanceId: "inst-203-sink-gfci",
      title: "Sink-side GFCI trips under load",
      description:
        "Kitchen outlet beside sink trips within 30 seconds under medium resistive load. Replace 20A GFCI receptacle and verify line/load lugs.",
      priority: "high",
      status: "open",
      observedAt: "2026-12-06T15:45:00.000Z",
      notes: "Breaker 14 feeds east counter circuit.",
      createdAt: "2026-12-06T15:45:00.000Z",
      updatedAt: "2026-12-06T15:45:00.000Z",
    },
    {
      id: "iss-203-hvac-resolved",
      unitId: "unit-a-203",
      roomId: "room-203-living",
      groupId: "grp-203-liv-hvac",
      title: "LG wall mount airflow rattle on high fan",
      description: "Blower wheel dust imbalance caused vibration at max heating speed.",
      priority: "low",
      status: "resolved",
      observedAt: "2026-11-16T09:10:00.000Z",
      notes: "Verified silent across heat and cool cycles.",
      resolutionText: "Cleaned intake filter screens and balanced blower louver clip.",
      resolvedAt: "2026-11-18T14:20:00.000Z",
      createdAt: "2026-11-16T09:10:00.000Z",
      updatedAt: "2026-11-18T14:20:00.000Z",
    },
    {
      id: "iss-104-gfci",
      unitId: "unit-a-104",
      roomId: "room-104-kitchen",
      groupId: "grp-104-kit-gfci",
      title: "GFCI test/reset button seized",
      description: "Unit 104 kitchen counter GFCI will not reset after test trip.",
      priority: "high",
      status: "in_progress",
      observedAt: "2026-12-07T11:35:00.000Z",
      notes: "Replacement 20A GFCI staged in cart.",
      createdAt: "2026-12-07T11:35:00.000Z",
      updatedAt: "2026-12-07T12:00:00.000Z",
    },
    {
      id: "iss-b203-hvac",
      unitId: "unit-b-203",
      roomId: "room-b203-living",
      groupId: "grp-b203-hvac",
      title: "LG wall mount condensate pan dripping",
      description: "Slow drip at bottom right edge of wall mount chassis during defrost cycle.",
      priority: "critical",
      status: "open",
      observedAt: "2026-12-05T19:05:00.000Z",
      notes: "Flush drain line with wet vac and check slope.",
      createdAt: "2026-12-05T19:05:00.000Z",
      updatedAt: "2026-12-05T19:05:00.000Z",
    },
  ];

  const recallLog: RecallLogEntry[] = [
    {
      id: "rec-init-1",
      timestamp: "2026-12-06T15:45:00.000Z",
      moduleId: "repair",
      action: "issue_logged",
      summary: "Logged high-priority issue on Building A • Unit 203 • Kitchen outlet beside sink",
      entityType: "issue",
      entityId: "iss-203-gfci-1",
    },
    {
      id: "rec-init-2",
      timestamp: "2026-12-07T11:35:00.000Z",
      moduleId: "rebuild",
      action: "turnover_audit",
      summary: "Flagged Building A • Unit 104 GFCI replacement during turnover inspection",
      entityType: "unit",
      entityId: "unit-a-104",
    },
  ];

  return {
    properties,
    buildings,
    units,
    rooms,
    componentGroups,
    componentInstances,
    occupancyTransitions,
    issues,
    templates: SYNTHETIC_TEMPLATES,
    recallLog,
  };
}

/**
 * Generates deterministic synthetic datasets for 200-unit and 4,000-unit performance tests.
 * Always preserves Building A Unit 203 so the core walkthrough remains reachable at scale.
 */
export function createScaleDataset(totalUnits: 200 | 4000): CanonicalDataset {
  const base = createWalkthroughDataset();
  const buildingCount = totalUnits === 200 ? 4 : 20;
  const unitsPerBuilding = Math.ceil(totalUnits / buildingCount);

  const buildings: BuildingRecord[] = [...base.buildings];
  for (let b = 2; b < buildingCount; b += 1) {
    const code = `BLDG-${String.fromCharCode(65 + (b % 26))}${b >= 26 ? Math.floor(b / 26) : ""}`;
    buildings.push({
      id: `bldg-scale-${b}`,
      propertyId: "prop-solstice",
      name: `Building ${code.replace("BLDG-", "")} — Sector ${b + 1}`,
      code,
      floors: 5,
      notes: "Synthetic scale test building.",
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
  }

  const units: UnitRecord[] = [...base.units];
  const rooms: RoomRecord[] = [...base.rooms];
  const componentGroups: ComponentGroupRecord[] = [...base.componentGroups];
  const componentInstances: ComponentInstanceRecord[] = [...base.componentInstances];
  const occupancyTransitions: OccupancyTransitionRecord[] = [...base.occupancyTransitions];
  const issues: IssueRecord[] = [...base.issues];

  const readinessPool: UnitRecord["readiness"][] = [
    "ready",
    "ready",
    "ready",
    "turnover",
    "not_ready",
    "unknown",
  ];

  let generated = units.length;
  for (let bIdx = 0; bIdx < buildings.length && generated < totalUnits; bIdx += 1) {
    const bldg = buildings[bIdx];
    for (let uNum = 1; uNum <= unitsPerBuilding && generated < totalUnits; uNum += 1) {
      const floor = Math.floor((uNum - 1) / 40) + 1;
      const roomNum = ((uNum - 1) % 40) + 1;
      const label = `${floor}${String(roomNum).padStart(2, "0")}`;

      // Avoid duplicating existing labels in Building A / B
      if (
        (bldg.id === "bldg-north" && (label === "203" || label === "104")) ||
        (bldg.id === "bldg-south" && (label === "203" || label === "101"))
      ) {
        continue;
      }

      const unitId = `unit-s-${bIdx}-${uNum}`;
      const isVacant = (bIdx * 31 + uNum * 7) % 6 === 0;
      const hasIssue = (bIdx * 17 + uNum * 13) % 7 === 0;
      const isCritical = hasIssue && uNum % 5 === 0;
      const beds = (uNum % 3) + 1;
      const baths = uNum % 4 === 0 ? 1.5 : uNum % 3 === 0 ? 2 : 1;

      units.push({
        id: unitId,
        propertyId: "prop-solstice",
        buildingId: bldg.id,
        kind: "unit",
        label,
        floor: String(floor),
        bedroomCount: beds,
        bathroomCount: baths,
        readiness: isVacant ? "turnover" : readinessPool[(bIdx + uNum) % readinessPool.length],
        notes: "",
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });

      const kitchenId = `room-s-${bIdx}-${uNum}-kit`;
      const livingId = `room-s-${bIdx}-${uNum}-liv`;
      rooms.push(
        {
          id: kitchenId,
          unitId,
          roomType: "kitchen",
          label: "Kitchen",
          notes: "",
          createdAt: BASE_TIME,
          updatedAt: BASE_TIME,
        },
        {
          id: livingId,
          unitId,
          roomType: "living",
          label: "Living Area",
          notes: "",
          createdAt: BASE_TIME,
          updatedAt: BASE_TIME,
        }
      );

      const outletGrpId = `grp-s-${bIdx}-${uNum}-gfci`;
      componentGroups.push(
        {
          id: outletGrpId,
          unitId,
          roomId: kitchenId,
          category: "electrical",
          functionalType: "gfci_outlet",
          subtype: "20A GFCI",
          totalQuantity: 2,
          attributes: {},
          condition: hasIssue ? "needs_attention" : "good",
          notes: "",
          createdAt: BASE_TIME,
          updatedAt: BASE_TIME,
        },
        {
          id: `grp-s-${bIdx}-${uNum}-hvac`,
          unitId,
          roomId: livingId,
          category: "hvac",
          functionalType: "lg_wall_mount_hvac",
          subtype: "12k BTU Wall Mount",
          totalQuantity: 1,
          attributes: { mode: "heat_and_ac" },
          condition: isCritical ? "faulty" : "good",
          notes: "",
          createdAt: BASE_TIME,
          updatedAt: BASE_TIME,
        }
      );

      occupancyTransitions.push({
        id: `occ-s-${bIdx}-${uNum}`,
        unitId,
        status: isVacant ? "vacant" : "occupied",
        effectiveAt: isVacant ? "2026-11-28T12:00:00.000Z" : "2026-07-01T12:00:00.000Z",
        recordedAt: BASE_TIME,
      });

      if (hasIssue) {
        issues.push({
          id: `iss-s-${bIdx}-${uNum}`,
          unitId,
          roomId: kitchenId,
          groupId: outletGrpId,
          title: isCritical ? "Breaker trips on kitchen GFCI" : "GFCI faceplate loose / test needed",
          description: "Synthetic scale-test maintenance issue.",
          priority: isCritical ? "critical" : "medium",
          status: uNum % 2 === 0 ? "open" : "in_progress",
          observedAt: "2026-12-03T10:00:00.000Z",
          notes: "",
          createdAt: "2026-12-03T10:00:00.000Z",
          updatedAt: "2026-12-03T10:00:00.000Z",
        });
      }

      generated += 1;
    }
  }

  return {
    properties: base.properties,
    buildings,
    units,
    rooms,
    componentGroups,
    componentInstances,
    occupancyTransitions,
    issues,
    templates: base.templates,
    recallLog: base.recallLog,
  };
}

export function createEmptyDataset(): CanonicalDataset {
  return {
    properties: [],
    buildings: [],
    units: [],
    rooms: [],
    componentGroups: [],
    componentInstances: [],
    occupancyTransitions: [],
    issues: [],
    templates: SYNTHETIC_TEMPLATES,
    recallLog: [],
  };
}

export function createDatasetForTier(tier: DatasetTier): CanonicalDataset {
  if (tier === "empty") return createEmptyDataset();
  if (tier === "scale_200") return createScaleDataset(200);
  if (tier === "scale_4000") return createScaleDataset(4000);
  return createWalkthroughDataset();
}
