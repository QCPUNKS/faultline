import type {
  CanonicalDataset,
  ComponentGroupRecord,
  ComponentInstanceRecord,
  GroupCountBreakdown,
  IssueRecord,
  OccupancySummary,
  OccupancyTransitionRecord,
  RoomDiscrepancy,
  RoomRecord,
  UnitDerivedMetrics,
  UnitRecord,
  UnitTemplateRecord,
  WorkspaceFilters,
} from "./types";

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

/**
 * Validates that unit label is non-empty and unique within its building.                  Created By: Jevante Boxley
 * Duplicate labels across DIFFERENT buildings are explicitly allowed.
 */
export function validateUnitLabelUnique(
  units: UnitRecord[],
  buildingId: string,
  label: string,
  excludeUnitId?: string
): ValidationResult {
  const normalized = label.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, error: "Unit label cannot be empty." };
  }
  const conflict = units.find(
    (u) =>
      !u.archivedAt &&
      u.buildingId === buildingId &&
      u.id !== excludeUnitId &&
      u.label.trim().toLowerCase() === normalized
  );
  if (conflict) {
    return {
      ok: false,
      error: `Unit "${label.trim()}" already exists in this building.`,
    };
  }
  return { ok: true };
}

/**
 * Validates bedroom/bathroom counts (nonnegative; bathrooms allow 0.5 increments).
 */
export function validateRoomCounts(
  bedroomCount: number | null,
  bathroomCount: number | null
): ValidationResult {
  if (bedroomCount !== null) {
    if (!Number.isFinite(bedroomCount) || bedroomCount < 0 || !Number.isInteger(bedroomCount)) {
      return { ok: false, error: "Bedroom count must be a nonnegative whole number or unknown." };
    }
  }
  if (bathroomCount !== null) {
    if (
      !Number.isFinite(bathroomCount) ||
      bathroomCount < 0 ||
      Math.round(bathroomCount * 2) !== bathroomCount * 2
    ) {
      return {
        ok: false,
        error: "Bathroom count must be nonnegative in 0.5 increments (half baths allowed) or unknown.",
      };
    }
  }
  return { ok: true };
}

/**
 * Computes active tracked vs untracked counts for a component group.
 * Group totalQuantity includes tracked instances (never double-counted).
 * null means UNKNOWN and is never treated as 0.
 */
export function computeGroupCounts(
  group: ComponentGroupRecord,
  allInstances: ComponentInstanceRecord[]
): GroupCountBreakdown {
  const trackedCount = allInstances.filter(
    (inst) => inst.groupId === group.id && !inst.archivedAt
  ).length;

  if (group.totalQuantity === null) {
    return {
      totalQuantity: null,
      trackedCount,
      untrackedCount: null,
      quantityWarning:
        trackedCount > 0
          ? `Total quantity is unknown (${trackedCount} tracked). Set an explicit total when surveyed.`
          : null,
    };
  }

  const untrackedCount = Math.max(0, group.totalQuantity - trackedCount);
  const quantityWarning =
    group.totalQuantity < trackedCount
      ? `Integrity warning: total (${group.totalQuantity}) is below tracked instances (${trackedCount}).`
      : null;

  return {
    totalQuantity: group.totalQuantity,
    trackedCount,
    untrackedCount,
    quantityWarning,
  };
}

/**
 * Validates changing a component group's total quantity.
 * - null (unknown) is valid
 * - negative or non-integer values are rejected
 * - quantity cannot drop below active tracked instance count without explicit archive/reassignment
 */
export function validateGroupQuantityChange(
  group: ComponentGroupRecord,
  allInstances: ComponentInstanceRecord[],
  nextQuantity: number | null
): ValidationResult {
  if (nextQuantity === null) {
    return { ok: true };
  }
  if (!Number.isFinite(nextQuantity) || !Number.isInteger(nextQuantity) || nextQuantity < 0) {
    return {
      ok: false,
      error: "Quantity must be a nonnegative integer (0 or greater) or set to Unknown.",
    };
  }
  const activeTracked = allInstances.filter(
    (inst) => inst.groupId === group.id && !inst.archivedAt
  ).length;
  if (nextQuantity < activeTracked) {
    return {
      ok: false,
      error: `Cannot reduce quantity to ${nextQuantity}: ${activeTracked} individually tracked instance(s) exist. Archive or reassign tracked instances first.`,
    };
  }
  return { ok: true };
}

/**
 * Derives current occupancy state, effective timeline, and vacancy duration.
 * Corrections supersede earlier records via `supersedesId` while preserving full audit history.
 * Future-dated entries stay in the timeline but never affect the current status.
 */
export function deriveOccupancySummary(
  unitTransitions: OccupancyTransitionRecord[],
  nowIso: string = new Date().toISOString()
): OccupancySummary {
  const supersededIds = new Set<string>();
  for (const t of unitTransitions) {
    if (t.supersedesId) {
      supersededIds.add(t.supersedesId);
    }
  }

  const effectiveTimeline = unitTransitions
    .filter((t) => !supersededIds.has(t.id))
    .slice()
    .sort((a, b) => {
      const effDiff = Date.parse(a.effectiveAt) - Date.parse(b.effectiveAt);
      if (effDiff !== 0) return effDiff;
      return Date.parse(a.recordedAt) - Date.parse(b.recordedAt);
    });

  const nowMs = Date.parse(nowIso);
  const elapsed = effectiveTimeline.filter((t) => Date.parse(t.effectiveAt) <= nowMs);

  if (elapsed.length === 0) {
    return {
      currentStatus: "unknown",
      lastTransition: null,
      vacantSince: null,
      vacancyDays: null,
      effectiveTimeline,
      supersededIds,
    };
  }

  const lastTransition = elapsed[elapsed.length - 1];
  let vacantSince: string | null = null;
  let vacancyDays: number | null = null;

  if (lastTransition.status === "vacant") {
    // Walk backward across contiguous vacant entries to find start of current vacancy spell
    let startIdx = elapsed.length - 1;
    while (startIdx > 0 && elapsed[startIdx - 1].status === "vacant") {
      startIdx -= 1;
    }
    vacantSince = elapsed[startIdx].effectiveAt;
    const diffMs = nowMs - Date.parse(vacantSince);
    vacancyDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }

  return {
    currentStatus: lastTransition.status,
    lastTransition,
    vacantSince,
    vacancyDays,
    effectiveTimeline,
    supersededIds,
  };
}

/**
 * Compares declared bedroom/bathroom counts against surveyed room records.
 * Displays discrepancies rather than silently overwriting user-entered counts.
 */
export function computeRoomDiscrepancy(
  unit: UnitRecord,
  unitRooms: RoomRecord[]
): RoomDiscrepancy {
  const activeRooms = unitRooms.filter((r) => !r.archivedAt);
  const surveyedBedrooms = activeRooms.filter((r) => r.roomType === "bedroom").length;
  const surveyedBathrooms = activeRooms.reduce((sum, r) => {
    if (r.roomType === "bathroom") return sum + 1;
    if (r.roomType === "half_bath") return sum + 0.5;
    return sum;
  }, 0);

  const messages: string[] = [];
  if (
    activeRooms.length > 0 &&
    unit.bedroomCount !== null &&
    unit.bedroomCount !== surveyedBedrooms
  ) {
    messages.push(
      `Declared ${unit.bedroomCount} bed(s), but ${surveyedBedrooms} bedroom record(s) surveyed.`
    );
  }
  if (
    activeRooms.length > 0 &&
    unit.bathroomCount !== null &&
    unit.bathroomCount !== surveyedBathrooms
  ) {
    messages.push(
      `Declared ${unit.bathroomCount} bath(s), but ${surveyedBathrooms} bathroom record(s) surveyed.`
    );
  }

  return {
    hasDiscrepancy: messages.length > 0,
    declaredBedrooms: unit.bedroomCount,
    surveyedBedrooms,
    declaredBathrooms: unit.bathroomCount,
    surveyedBathrooms,
    messages,
  };
}

/**
 * Derives canonical metrics for a unit from the shared dataset.
 * Used identically by Graph, Cards, List, and Inspector so counts never diverge.
 */
export function deriveUnitMetrics(
  dataset: CanonicalDataset,
  unitId: string,
  nowIso: string = new Date().toISOString()
): UnitDerivedMetrics {
  const unit = dataset.units.find((u) => u.id === unitId);
  const unitRooms = dataset.rooms.filter((r) => r.unitId === unitId && !r.archivedAt);
  const unitGroups = dataset.componentGroups.filter(
    (g) => g.unitId === unitId && !g.archivedAt
  );
  const unitInstances = dataset.componentInstances.filter(
    (i) => i.unitId === unitId && !i.archivedAt
  );
  const unitIssues = dataset.issues.filter((iss) => iss.unitId === unitId && !iss.archivedAt);
  const unitTransitions = dataset.occupancyTransitions.filter((t) => t.unitId === unitId);

  let openIssueCount = 0;
  let inProgressIssueCount = 0;
  let resolvedIssueCount = 0;
  let criticalIssueCount = 0;

  for (const issue of unitIssues) {
    if (issue.status === "open") openIssueCount += 1;
    else if (issue.status === "in_progress") inProgressIssueCount += 1;
    else if (issue.status === "resolved") resolvedIssueCount += 1;
    if (issue.status !== "resolved" && (issue.priority === "critical" || issue.priority === "high")) {
      criticalIssueCount += 1;
    }
  }

  const faultyComponentCount =
    unitGroups.filter((g) => g.condition === "faulty" || g.condition === "out_of_service").length +
    unitInstances.filter((i) => i.condition === "faulty" || i.condition === "out_of_service").length;

  return {
    unitId,
    roomCount: unitRooms.length,
    groupCount: unitGroups.length,
    trackedInstanceCount: unitInstances.length,
    openIssueCount,
    inProgressIssueCount,
    unresolvedIssueCount: openIssueCount + inProgressIssueCount,
    resolvedIssueCount,
    criticalIssueCount,
    faultyComponentCount,
    occupancy: deriveOccupancySummary(unitTransitions, nowIso),
    discrepancy: unit
      ? computeRoomDiscrepancy(unit, unitRooms)
      : {
          hasDiscrepancy: false,
          declaredBedrooms: null,
          surveyedBedrooms: 0,
          declaredBathrooms: null,
          surveyedBathrooms: 0,
          messages: [],
        },
  };
}

/**
 * Fast O(N) batch metrics derivation for 200-unit and 4,000-unit datasets.
 * Guarantees Graph, Cards, and List stay 100% synchronized without O(N^2) scans.
 */
export function buildUnitMetricsIndex(
  dataset: CanonicalDataset,
  nowIso: string = new Date().toISOString()
): Map<string, UnitDerivedMetrics> {
  const roomsByUnit = new Map<string, RoomRecord[]>();
  const groupsByUnit = new Map<string, ComponentGroupRecord[]>();
  const instancesByUnit = new Map<string, ComponentInstanceRecord[]>();
  const issuesByUnit = new Map<string, IssueRecord[]>();
  const transitionsByUnit = new Map<string, OccupancyTransitionRecord[]>();

  for (const r of dataset.rooms) {
    if (r.archivedAt) continue;
    let arr = roomsByUnit.get(r.unitId);
    if (!arr) {
      arr = [];
      roomsByUnit.set(r.unitId, arr);
    }
    arr.push(r);
  }

  for (const g of dataset.componentGroups) {
    if (g.archivedAt) continue;
    let arr = groupsByUnit.get(g.unitId);
    if (!arr) {
      arr = [];
      groupsByUnit.set(g.unitId, arr);
    }
    arr.push(g);
  }

  for (const inst of dataset.componentInstances) {
    if (inst.archivedAt) continue;
    let arr = instancesByUnit.get(inst.unitId);
    if (!arr) {
      arr = [];
      instancesByUnit.set(inst.unitId, arr);
    }
    arr.push(inst);
  }

  for (const iss of dataset.issues) {
    if (iss.archivedAt) continue;
    let arr = issuesByUnit.get(iss.unitId);
    if (!arr) {
      arr = [];
      issuesByUnit.set(iss.unitId, arr);
    }
    arr.push(iss);
  }

  for (const t of dataset.occupancyTransitions) {
    let arr = transitionsByUnit.get(t.unitId);
    if (!arr) {
      arr = [];
      transitionsByUnit.set(t.unitId, arr);
    }
    arr.push(t);
  }

  const index = new Map<string, UnitDerivedMetrics>();
  for (const unit of dataset.units) {
    if (unit.archivedAt) continue;
    const rooms = roomsByUnit.get(unit.id) ?? [];
    const groups = groupsByUnit.get(unit.id) ?? [];
    const instances = instancesByUnit.get(unit.id) ?? [];
    const issues = issuesByUnit.get(unit.id) ?? [];
    const transitions = transitionsByUnit.get(unit.id) ?? [];

    let openIssueCount = 0;
    let inProgressIssueCount = 0;
    let resolvedIssueCount = 0;
    let criticalIssueCount = 0;

    for (const iss of issues) {
      if (iss.status === "open") openIssueCount += 1;
      else if (iss.status === "in_progress") inProgressIssueCount += 1;
      else if (iss.status === "resolved") resolvedIssueCount += 1;
      if (iss.status !== "resolved" && (iss.priority === "critical" || iss.priority === "high")) {
        criticalIssueCount += 1;
      }
    }

    let faultyComponentCount = 0;
    for (const g of groups) {
      if (g.condition === "faulty" || g.condition === "out_of_service") {
        faultyComponentCount += 1;
      }
    }
    for (const inst of instances) {
      if (inst.condition === "faulty" || inst.condition === "out_of_service") {
        faultyComponentCount += 1;
      }
    }

    index.set(unit.id, {
      unitId: unit.id,
      roomCount: rooms.length,
      groupCount: groups.length,
      trackedInstanceCount: instances.length,
      openIssueCount,
      inProgressIssueCount,
      unresolvedIssueCount: openIssueCount + inProgressIssueCount,
      resolvedIssueCount,
      criticalIssueCount,
      faultyComponentCount,
      occupancy: deriveOccupancySummary(transitions, nowIso),
      discrepancy: computeRoomDiscrepancy(unit, rooms),
    });
  }

  return index;
}

/**
 * Shared filter across Graph, Cards, and Compact List so all three views stay aligned.
 */
export function filterUnitsCanonical(
  dataset: CanonicalDataset,
  metricsIndex: Map<string, UnitDerivedMetrics>,
  filters: WorkspaceFilters
): UnitRecord[] {
  const q = filters.query.trim().toLowerCase();

  // Pre-build search text maps only when a query or category filter is active
  let matchingUnitIdsByText: Set<string> | null = null;
  let matchingUnitIdsByCategory: Set<string> | null = null;

  if (filters.category !== "all") {
    matchingUnitIdsByCategory = new Set<string>();
    for (const g of dataset.componentGroups) {
      if (!g.archivedAt && g.category === filters.category) {
        matchingUnitIdsByCategory.add(g.unitId);
      }
    }
  }

  if (q) {
    matchingUnitIdsByText = new Set<string>();
    for (const r of dataset.rooms) {
      if (!r.archivedAt && (r.label.toLowerCase().includes(q) || r.roomType.toLowerCase().includes(q))) {
        matchingUnitIdsByText.add(r.unitId);
      }
    }
    for (const g of dataset.componentGroups) {
      if (
        !g.archivedAt &&
        (g.functionalType.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          (g.subtype && g.subtype.toLowerCase().includes(q)) ||
          g.notes.toLowerCase().includes(q))
      ) {
        matchingUnitIdsByText.add(g.unitId);
      }
    }
    for (const inst of dataset.componentInstances) {
      if (!inst.archivedAt && inst.locationLabel.toLowerCase().includes(q)) {
        matchingUnitIdsByText.add(inst.unitId);
      }
    }
    for (const iss of dataset.issues) {
      if (
        !iss.archivedAt &&
        (iss.title.toLowerCase().includes(q) ||
          iss.description.toLowerCase().includes(q) ||
          iss.status.toLowerCase().includes(q) ||
          iss.priority.toLowerCase().includes(q))
      ) {
        matchingUnitIdsByText.add(iss.unitId);
      }
    }
  }

  const buildingNameById = new Map<string, string>();
  for (const b of dataset.buildings) {
    buildingNameById.set(b.id, `${b.name} ${b.code}`.toLowerCase());
  }

  return dataset.units.filter((u) => {
    if (u.archivedAt) return false;
    if (filters.buildingId !== "all" && u.buildingId !== filters.buildingId) return false;

    const metrics = metricsIndex.get(u.id);
    if (!metrics) return false;

    if (filters.occupancy !== "all" && metrics.occupancy.currentStatus !== filters.occupancy) {
      return false;
    }
    if (filters.readiness !== "all" && u.readiness !== filters.readiness) {
      return false;
    }
    if (filters.issueFilter === "unresolved" && metrics.unresolvedIssueCount === 0) {
      return false;
    }
    if (filters.issueFilter === "critical" && metrics.criticalIssueCount === 0) {
      return false;
    }
    if (filters.issueFilter === "clean" && metrics.unresolvedIssueCount > 0) {
      return false;
    }
    if (matchingUnitIdsByCategory && !matchingUnitIdsByCategory.has(u.id)) {
      return false;
    }

    if (q) {
      const bText = buildingNameById.get(u.buildingId) ?? "";
      const directMatch =
        u.label.toLowerCase().includes(q) ||
        u.notes.toLowerCase().includes(q) ||
        u.readiness.toLowerCase().includes(q) ||
        metrics.occupancy.currentStatus.toLowerCase().includes(q) ||
        bText.includes(q);
      if (!directMatch && !(matchingUnitIdsByText && matchingUnitIdsByText.has(u.id))) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Duplicates a unit's composition (rooms & component groups) into a new unit.
 * NEVER copies stable IDs, occupancy history, issues, inspection dates, or tracked instance histories.
 */
export function buildDuplicatedUnitComposition(
  dataset: CanonicalDataset,
  sourceUnitId: string,
  targetBuildingId: string,
  newLabel: string,
  idGen: (prefix: string) => string,
  nowIso: string = new Date().toISOString()
): {
  unit: UnitRecord;
  rooms: RoomRecord[];
  componentGroups: ComponentGroupRecord[];
} {
  const source = dataset.units.find((u) => u.id === sourceUnitId);
  if (!source) {
    throw new Error(`Source unit "${sourceUnitId}" not found.`);
  }
  const targetBuilding = dataset.buildings.find((b) => b.id === targetBuildingId && !b.archivedAt);
  if (!targetBuilding) {
    throw new Error("Selected building does not exist.");
  }
  const validation = validateUnitLabelUnique(dataset.units, targetBuildingId, newLabel);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const newUnitId = idGen("unit");
  const unit: UnitRecord = {
    id: newUnitId,
    propertyId: targetBuilding.propertyId,
    buildingId: targetBuildingId,
    kind: source.kind,
    label: newLabel.trim(),
    floor: source.floor,
    bedroomCount: source.bedroomCount,
    bathroomCount: source.bathroomCount,
    readiness: "unknown",
    templateRef: `duplicate:${source.label}`,
    notes: "",
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const sourceRooms = dataset.rooms.filter((r) => r.unitId === sourceUnitId && !r.archivedAt);
  const roomIdMap = new Map<string, string>();
  const rooms: RoomRecord[] = sourceRooms.map((sr) => {
    const newRoomId = idGen("room");
    roomIdMap.set(sr.id, newRoomId);
    return {
      id: newRoomId,
      unitId: newUnitId,
      roomType: sr.roomType,
      label: sr.label,
      notes: "",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  const sourceGroups = dataset.componentGroups.filter(
    (g) => g.unitId === sourceUnitId && !g.archivedAt
  );
  const componentGroups: ComponentGroupRecord[] = sourceGroups
    .filter((sg) => roomIdMap.has(sg.roomId))
    .map((sg) => ({
      id: idGen("grp"),
      unitId: newUnitId,
      roomId: roomIdMap.get(sg.roomId)!,
      category: sg.category,
      functionalType: sg.functionalType,
      subtype: sg.subtype,
      totalQuantity: sg.totalQuantity,
      attributes: { ...sg.attributes },
      condition: "unknown",
      notes: "",
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

  return { unit, rooms, componentGroups };
}

/**
 * Instantiates rooms and component groups from a reusable template for an existing unit.
 * Copies composition ONLY; never copies issues, occupancy, or identifiers.
 */
export function buildTemplateInstantiation(
  template: UnitTemplateRecord,
  unitId: string,
  idGen: (prefix: string) => string,
  nowIso: string = new Date().toISOString()
): { rooms: RoomRecord[]; componentGroups: ComponentGroupRecord[] } {
  const rooms: RoomRecord[] = [];
  const componentGroups: ComponentGroupRecord[] = [];

  for (const tr of template.rooms) {
    const roomId = idGen("room");
    rooms.push({
      id: roomId,
      unitId,
      roomType: tr.roomType,
      label: tr.label,
      notes: tr.notes ?? "",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    for (const tg of tr.groups) {
      componentGroups.push({
        id: idGen("grp"),
        unitId,
        roomId,
        category: tg.category,
        functionalType: tg.functionalType,
        subtype: tg.subtype,
        totalQuantity: tg.totalQuantity,
        attributes: { ...(tg.attributes ?? {}) },
        condition: "unknown",
        notes: tg.notes ?? "",
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return { rooms, componentGroups };
}

/**
 * Exports canonical unit + component summary CSV with stable IDs and location labels.
 */
export function exportUnitsCsv(
  dataset: CanonicalDataset,
  metricsIndex: Map<string, UnitDerivedMetrics>
): string {
  const bMap = new Map(dataset.buildings.map((b) => [b.id, b]));
  const headers = [
    "unit_id",
    "building_id",
    "building_code",
    "unit_label",
    "kind",
    "floor",
    "bedrooms",
    "bathrooms",
    "occupancy",
    "vacancy_days",
    "readiness",
    "rooms",
    "component_groups",
    "tracked_instances",
    "unresolved_issues",
    "resolved_issues",
  ];
  const escape = (v: unknown) => {
    const raw = v === null || v === undefined ? "" : String(v);
    // Spreadsheets execute cells that start with these characters; a leading quote keeps them as text.
    const s = typeof v === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (s.includes(",") || s.includes('"') || /[\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const rows = [headers.join(",")];
  for (const u of dataset.units) {
    if (u.archivedAt) continue;
    const b = bMap.get(u.buildingId);
    const m = metricsIndex.get(u.id);
    rows.push(
      [
        u.id,
        u.buildingId,
        b?.code ?? "",
        u.label,
        u.kind,
        u.floor ?? "",
        u.bedroomCount ?? "unknown",
        u.bathroomCount ?? "unknown",
        m?.occupancy.currentStatus ?? "unknown",
        m?.occupancy.vacancyDays ?? "",
        u.readiness,
        m?.roomCount ?? 0,
        m?.groupCount ?? 0,
        m?.trackedInstanceCount ?? 0,
        m?.unresolvedIssueCount ?? 0,
        m?.resolvedIssueCount ?? 0,
      ]
        .map(escape)
        .join(",")
    );
  }
  return rows.join("\n");
}
