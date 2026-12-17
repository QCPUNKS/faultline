import type {
  CanonicalDataset,
  ComponentCategory,
  ComponentGroupRecord,
  ComponentInstanceRecord,
  ConditionState,
  IssuePriority,
  IssueRecord,
  IssueStatus,
  ModuleId,
  OccupancyState,
  OccupancyTransitionRecord,
  ReadinessState,
  RecallLogEntry,
  RoomRecord,
  RoomType,
  UnitKind,
  UnitRecord,
} from "../domain/types";
import {
  buildDuplicatedUnitComposition,
  buildTemplateInstantiation,
  validateGroupQuantityChange,
  validateRoomCounts,
  validateUnitLabelUnique,
} from "../domain/invariants";

let seq = 1;
export function createStableId(prefix: string): string {
  seq += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${seq}-${rand}`;
}

export interface ActionResult {
  ok: boolean;
  dataset: CanonicalDataset;
  error?: string;
  createdId?: string;
}

export function appendRecall(
  dataset: CanonicalDataset,
  entry: Omit<RecallLogEntry, "id" | "timestamp">,
  nowIso: string
): RecallLogEntry[] {
  const next: RecallLogEntry = {
    id: createStableId("rec"),
    timestamp: nowIso,
    ...entry,
  };
  return [next, ...dataset.recallLog].slice(0, 250);
}

export function createUnitAction(
  dataset: CanonicalDataset,
  input: {
    buildingId: string;
    /** Names for the property and building created on first run; ignored once a building exists. */
    propertyName?: string;
    buildingName?: string;
    label: string;
    kind: UnitKind;
    floor?: string;
    bedroomCount: number | null;
    bathroomCount: number | null;
    readiness: ReadinessState;
    initialOccupancy: OccupancyState;
    templateId?: string;
    notes?: string;
  },
  moduleId: ModuleId = "explorer"
): ActionResult {
  const now = new Date().toISOString();
  let workingProperties = dataset.properties;
  let workingBuildings = dataset.buildings;
  let bldg = workingBuildings.find((b) => b.id === input.buildingId);

  // First-run onboarding: automatically seed a root Property & Building when workspace is empty
  if (!bldg && workingBuildings.length === 0) {
    const propId = createStableId("prop");
    const bldgId = createStableId("bldg");
    workingProperties = [
      {
        id: propId,
        name: input.propertyName?.trim() || "Primary Property",
        code: "PROP-01",
        notes: "",
        createdAt: now,
        updatedAt: now,
      },
    ];
    bldg = {
      id: bldgId,
      propertyId: propId,
      name: input.buildingName?.trim() || "Building A",
      code: "BLDG-A",
      floors: 3,
      notes: "",
      createdAt: now,
      updatedAt: now,
    };
    workingBuildings = [bldg];
  }

  if (!bldg) {
    return { ok: false, dataset, error: "Selected building does not exist." };
  }
  const labelCheck = validateUnitLabelUnique(dataset.units, bldg.id, input.label);
  if (!labelCheck.ok) {
    return { ok: false, dataset, error: labelCheck.error };
  }
  const countsCheck = validateRoomCounts(input.bedroomCount, input.bathroomCount);
  if (!countsCheck.ok) {
    return { ok: false, dataset, error: countsCheck.error };
  }

  const unitId = createStableId("unit");
  const newUnit: UnitRecord = {
    id: unitId,
    propertyId: bldg.propertyId,
    buildingId: bldg.id,
    kind: input.kind,
    label: input.label.trim(),
    floor: input.floor?.trim() || undefined,
    bedroomCount: input.bedroomCount,
    bathroomCount: input.bathroomCount,
    readiness: input.readiness,
    templateRef: input.templateId || undefined,
    notes: input.notes?.trim() ?? "",
    createdAt: now,
    updatedAt: now,
  };

  let extraRooms: RoomRecord[] = [];
  let extraGroups: ComponentGroupRecord[] = [];
  if (input.templateId) {
    const tpl = dataset.templates.find((t) => t.id === input.templateId);
    if (tpl) {
      const inst = buildTemplateInstantiation(tpl, unitId, createStableId, now);
      extraRooms = inst.rooms;
      extraGroups = inst.componentGroups;
    }
  }

  const newTransitions: OccupancyTransitionRecord[] =
    input.initialOccupancy !== "unknown"
      ? [
          {
            id: createStableId("occ"),
            unitId,
            status: input.initialOccupancy,
            effectiveAt: now,
            recordedAt: now,
            note: "Initial occupancy recorded at unit creation.",
          },
        ]
      : [];

  return {
    ok: true,
    createdId: unitId,
    dataset: {
      ...dataset,
      properties: workingProperties,
      buildings: workingBuildings,
      units: [newUnit, ...dataset.units],
      rooms: [...dataset.rooms, ...extraRooms],
      componentGroups: [...dataset.componentGroups, ...extraGroups],
      occupancyTransitions: [...dataset.occupancyTransitions, ...newTransitions],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "unit_created",
          summary: `Created ${bldg.code} • ${newUnit.kind === "common_area" ? "" : "Unit "}${newUnit.label}${
            input.templateId ? " from template" : ""
          }`,
          entityType: "unit",
          entityId: unitId,
        },
        now
      ),
    },
  };
}

export function updateUnitAction(
  dataset: CanonicalDataset,
  unitId: string,
  patch: {
    label?: string;
    floor?: string;
    bedroomCount?: number | null;
    bathroomCount?: number | null;
    readiness?: ReadinessState;
    notes?: string;
  },
  moduleId: ModuleId = "explorer"
): ActionResult {
  const existing = dataset.units.find((u) => u.id === unitId);
  if (!existing) return { ok: false, dataset, error: "Unit not found." };

  const nextLabel = patch.label !== undefined ? patch.label : existing.label;
  const labelCheck = validateUnitLabelUnique(dataset.units, existing.buildingId, nextLabel, unitId);
  if (!labelCheck.ok) return { ok: false, dataset, error: labelCheck.error };

  const nextBed = patch.bedroomCount !== undefined ? patch.bedroomCount : existing.bedroomCount;
  const nextBath = patch.bathroomCount !== undefined ? patch.bathroomCount : existing.bathroomCount;
  const countCheck = validateRoomCounts(nextBed, nextBath);
  if (!countCheck.ok) return { ok: false, dataset, error: countCheck.error };

  const now = new Date().toISOString();
  const updated: UnitRecord = {
    ...existing,
    label: nextLabel.trim(),
    floor: patch.floor !== undefined ? patch.floor.trim() || undefined : existing.floor,
    bedroomCount: nextBed,
    bathroomCount: nextBath,
    readiness: patch.readiness ?? existing.readiness,
    notes: patch.notes !== undefined ? patch.notes : existing.notes,
    updatedAt: now,
  };

  return {
    ok: true,
    dataset: {
      ...dataset,
      units: dataset.units.map((u) => (u.id === unitId ? updated : u)),
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "unit_updated",
          summary: `Updated Unit ${updated.label} (beds: ${updated.bedroomCount ?? "unknown"}, baths: ${
            updated.bathroomCount ?? "unknown"
          }, readiness: ${updated.readiness})`,
          entityType: "unit",
          entityId: unitId,
        },
        now
      ),
    },
  };
}

export function duplicateUnitAction(
  dataset: CanonicalDataset,
  sourceUnitId: string,
  targetBuildingId: string,
  newLabel: string,
  moduleId: ModuleId = "explorer"
): ActionResult {
  try {
    const now = new Date().toISOString();
    const { unit, rooms, componentGroups } = buildDuplicatedUnitComposition(
      dataset,
      sourceUnitId,
      targetBuildingId,
      newLabel,
      createStableId,
      now
    );
    return {
      ok: true,
      createdId: unit.id,
      dataset: {
        ...dataset,
        units: [unit, ...dataset.units],
        rooms: [...dataset.rooms, ...rooms],
        componentGroups: [...dataset.componentGroups, ...componentGroups],
        recallLog: appendRecall(
          dataset,
          {
            moduleId,
            action: "unit_duplicated",
            summary: `Duplicated composition into Unit ${unit.label} (${rooms.length} rooms, ${componentGroups.length} groups; history & issues isolated)`,
            entityType: "unit",
            entityId: unit.id,
          },
          now
        ),
      },
    };
  } catch (err) {
    return {
      ok: false,
      dataset,
      error: err instanceof Error ? err.message : "Failed to duplicate unit.",
    };
  }
}

export function applyTemplateAction(
  dataset: CanonicalDataset,
  unitId: string,
  templateId: string,
  moduleId: ModuleId = "explorer"
): ActionResult {
  const unit = dataset.units.find((u) => u.id === unitId);
  const tpl = dataset.templates.find((t) => t.id === templateId);
  if (!unit || !tpl) {
    return { ok: false, dataset, error: "Unit or template not found." };
  }
  const hasRooms = dataset.rooms.some((r) => r.unitId === unitId && !r.archivedAt);
  if (unit.templateRef === tpl.id && hasRooms) {
    return { ok: false, dataset, error: `"${tpl.name}" is already applied to this unit.` };
  }
  const now = new Date().toISOString();
  const { rooms, componentGroups } = buildTemplateInstantiation(tpl, unitId, createStableId, now);
  return {
    ok: true,
    dataset: {
      ...dataset,
      units: dataset.units.map((u) =>
        u.id === unitId ? { ...u, templateRef: tpl.id, updatedAt: now } : u
      ),
      rooms: [...dataset.rooms, ...rooms],
      componentGroups: [...dataset.componentGroups, ...componentGroups],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "template_applied",
          summary: `Applied template "${tpl.name}" to Unit ${unit.label} (+${rooms.length} rooms, +${componentGroups.length} groups)`,
          entityType: "unit",
          entityId: unitId,
        },
        now
      ),
    },
  };
}

export function addRoomAction(
  dataset: CanonicalDataset,
  unitId: string,
  roomType: RoomType,
  label: string,
  notes: string = "",
  moduleId: ModuleId = "explorer"
): ActionResult {
  if (!label.trim()) {
    return { ok: false, dataset, error: "Room label cannot be empty." };
  }
  const unit = dataset.units.find((u) => u.id === unitId);
  if (!unit) return { ok: false, dataset, error: "Unit not found." };

  const now = new Date().toISOString();
  const roomId = createStableId("room");
  const room: RoomRecord = {
    id: roomId,
    unitId,
    roomType,
    label: label.trim(),
    notes: notes.trim(),
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    createdId: roomId,
    dataset: {
      ...dataset,
      rooms: [...dataset.rooms, room],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "room_added",
          summary: `Added room "${room.label}" to Unit ${unit.label}`,
          entityType: "room",
          entityId: roomId,
        },
        now
      ),
    },
  };
}

export function addComponentGroupAction(
  dataset: CanonicalDataset,
  input: {
    unitId: string;
    roomId: string;
    category: ComponentCategory;
    functionalType: string;
    subtype?: string;
    totalQuantity: number | null;
    condition?: ConditionState;
    attributes?: Record<string, string | number | boolean>;
    notes?: string;
  },
  moduleId: ModuleId = "explorer"
): ActionResult {
  if (!input.category.trim() || !input.functionalType.trim()) {
    return { ok: false, dataset, error: "Category and functional type are required." };
  }
  if (
    input.totalQuantity !== null &&
    (!Number.isInteger(input.totalQuantity) || input.totalQuantity < 0)
  ) {
    return { ok: false, dataset, error: "Quantity must be a nonnegative integer or unknown." };
  }

  const now = new Date().toISOString();
  const groupId = createStableId("grp");
  const group: ComponentGroupRecord = {
    id: groupId,
    unitId: input.unitId,
    roomId: input.roomId,
    category: input.category.trim(),
    functionalType: input.functionalType.trim(),
    subtype: input.subtype?.trim() || undefined,
    totalQuantity: input.totalQuantity,
    attributes: { ...(input.attributes ?? {}) },
    condition: input.condition ?? "unknown",
    notes: input.notes?.trim() ?? "",
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    createdId: groupId,
    dataset: {
      ...dataset,
      componentGroups: [...dataset.componentGroups, group],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "group_added",
          summary: `Added ${group.functionalType} (${
            group.totalQuantity === null ? "unknown qty" : `qty ${group.totalQuantity}`
          })`,
          entityType: "group",
          entityId: groupId,
        },
        now
      ),
    },
  };
}

export function updateGroupQuantityAction(
  dataset: CanonicalDataset,
  groupId: string,
  nextQuantity: number | null,
  moduleId: ModuleId = "explorer"
): ActionResult {
  const group = dataset.componentGroups.find((g) => g.id === groupId);
  if (!group) return { ok: false, dataset, error: "Component group not found." };

  const validation = validateGroupQuantityChange(group, dataset.componentInstances, nextQuantity);
  if (!validation.ok) return { ok: false, dataset, error: validation.error };

  const now = new Date().toISOString();
  return {
    ok: true,
    dataset: {
      ...dataset,
      componentGroups: dataset.componentGroups.map((g) =>
        g.id === groupId ? { ...g, totalQuantity: nextQuantity, updatedAt: now } : g
      ),
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "quantity_updated",
          summary: `Updated ${group.functionalType} quantity to ${
            nextQuantity === null ? "Unknown" : nextQuantity
          }`,
          entityType: "group",
          entityId: groupId,
        },
        now
      ),
    },
  };
}

export function updateGroupConditionAction(
  dataset: CanonicalDataset,
  groupId: string,
  condition: ConditionState,
  moduleId: ModuleId = "explorer"
): ActionResult {
  const group = dataset.componentGroups.find((g) => g.id === groupId);
  if (!group) return { ok: false, dataset, error: "Component group not found." };

  const now = new Date().toISOString();
  return {
    ok: true,
    dataset: {
      ...dataset,
      componentGroups: dataset.componentGroups.map((g) =>
        g.id === groupId ? { ...g, condition, lastInspectedAt: now, updatedAt: now } : g
      ),
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "condition_updated",
          summary: `Set ${group.functionalType} condition -> ${condition}`,
          entityType: "group",
          entityId: groupId,
        },
        now
      ),
    },
  };
}

export function promoteTrackedInstanceAction(
  dataset: CanonicalDataset,
  input: {
    groupId: string;
    locationLabel: string;
    condition?: ConditionState;
    notes?: string;
  },
  moduleId: ModuleId = "explorer"
): ActionResult {
  const group = dataset.componentGroups.find((g) => g.id === input.groupId);
  if (!group) return { ok: false, dataset, error: "Component group not found." };
  if (!input.locationLabel.trim()) {
    return { ok: false, dataset, error: "Location label is required for a tracked instance." };
  }

  const activeTracked = dataset.componentInstances.filter(
    (i) => i.groupId === group.id && !i.archivedAt
  ).length;

  // If totalQuantity is known and equals activeTracked, auto-bump totalQuantity by 1 so tracked never exceeds total
  const nextGroupTotal =
    group.totalQuantity !== null && activeTracked + 1 > group.totalQuantity
      ? activeTracked + 1
      : group.totalQuantity;

  const now = new Date().toISOString();
  const instanceId = createStableId("inst");
  const instance: ComponentInstanceRecord = {
    id: instanceId,
    groupId: group.id,
    unitId: group.unitId,
    roomId: group.roomId,
    locationLabel: input.locationLabel.trim(),
    condition: input.condition ?? "unknown",
    notes: input.notes?.trim() ?? "",
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    createdId: instanceId,
    dataset: {
      ...dataset,
      componentGroups: dataset.componentGroups.map((g) =>
        g.id === group.id ? { ...g, totalQuantity: nextGroupTotal, updatedAt: now } : g
      ),
      componentInstances: [...dataset.componentInstances, instance],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "instance_promoted",
          summary: `Tracked individual fixture "${instance.locationLabel}" under ${group.functionalType}`,
          entityType: "instance",
          entityId: instanceId,
        },
        now
      ),
    },
  };
}

export function updateInstanceConditionAction(
  dataset: CanonicalDataset,
  instanceId: string,
  condition: ConditionState,
  moduleId: ModuleId = "explorer"
): ActionResult {
  const inst = dataset.componentInstances.find((i) => i.id === instanceId);
  if (!inst) return { ok: false, dataset, error: "Tracked instance not found." };
  const now = new Date().toISOString();
  return {
    ok: true,
    dataset: {
      ...dataset,
      componentInstances: dataset.componentInstances.map((i) =>
        i.id === instanceId ? { ...i, condition, lastInspectedAt: now, updatedAt: now } : i
      ),
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "instance_condition",
          summary: `Set "${inst.locationLabel}" condition -> ${condition}`,
          entityType: "instance",
          entityId: instanceId,
        },
        now
      ),
    },
  };
}

export function archiveInstanceAction(
  dataset: CanonicalDataset,
  instanceId: string,
  moduleId: ModuleId = "explorer"
): ActionResult {
  const inst = dataset.componentInstances.find((i) => i.id === instanceId);
  if (!inst) return { ok: false, dataset, error: "Tracked instance not found." };
  const now = new Date().toISOString();
  // Archive preserves historical records and unresolved issues
  return {
    ok: true,
    dataset: {
      ...dataset,
      componentInstances: dataset.componentInstances.map((i) =>
        i.id === instanceId ? { ...i, archivedAt: now, updatedAt: now } : i
      ),
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "instance_archived",
          summary: `Archived tracked instance "${inst.locationLabel}" (history preserved)`,
          entityType: "instance",
          entityId: instanceId,
        },
        now
      ),
    },
  };
}

export function createIssueAction(
  dataset: CanonicalDataset,
  input: {
    unitId: string;
    roomId?: string;
    groupId?: string;
    instanceId?: string;
    title: string;
    description: string;
    priority: IssuePriority;
    notes?: string;
  },
  moduleId: ModuleId = "repair"
): ActionResult {
  if (!input.title.trim()) {
    return { ok: false, dataset, error: "Issue title / problem summary is required." };
  }
  const now = new Date().toISOString();
  const issueId = createStableId("iss");
  const issue: IssueRecord = {
    id: issueId,
    unitId: input.unitId,
    roomId: input.roomId || undefined,
    groupId: input.groupId || undefined,
    instanceId: input.instanceId || undefined,
    title: input.title.trim(),
    description: input.description.trim(),
    priority: input.priority,
    status: "open",
    observedAt: now,
    notes: input.notes?.trim() ?? "",
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    createdId: issueId,
    dataset: {
      ...dataset,
      issues: [issue, ...dataset.issues],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: "issue_created",
          summary: `Opened [${issue.priority.toUpperCase()}] issue: ${issue.title}`,
          entityType: "issue",
          entityId: issueId,
        },
        now
      ),
    },
  };
}

/**
 * Transitions an issue status (open / in_progress / resolved).
 * Resolving an issue NEVER silently modifies component condition.
 */
export function updateIssueStatusAction(
  dataset: CanonicalDataset,
  issueId: string,
  status: IssueStatus,
  resolutionText?: string,
  moduleId: ModuleId = "repair"
): ActionResult {
  const existing = dataset.issues.find((i) => i.id === issueId);
  if (!existing) return { ok: false, dataset, error: "Issue not found." };
  if (status === "resolved" && !resolutionText?.trim() && !existing.resolutionText) {
    return { ok: false, dataset, error: "Provide a brief resolution note when resolving an issue." };
  }
  const now = new Date().toISOString();
  const isReopening = existing.status === "resolved" && status !== "resolved";
  const previousResolution = isReopening
    ? `Previous resolution (${existing.resolvedAt?.slice(0, 10) ?? "undated"}): ${existing.resolutionText ?? "none recorded"}`
    : "";
  const updated: IssueRecord = {
    ...existing,
    status,
    notes: [existing.notes, previousResolution].filter(Boolean).join("\n"),
    resolutionText:
      status === "resolved"
        ? resolutionText?.trim() || existing.resolutionText
        : undefined,
    resolvedAt: status === "resolved" ? now : undefined,
    updatedAt: now,
  };

  return {
    ok: true,
    dataset: {
      ...dataset,
      issues: dataset.issues.map((i) => (i.id === issueId ? updated : i)),
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: status === "resolved" ? "issue_resolved" : "issue_updated",
          summary:
            status === "resolved"
              ? `Resolved issue "${updated.title}" (component condition unchanged unless explicitly edited)`
              : `Moved issue "${updated.title}" -> ${status}`,
          entityType: "issue",
          entityId: issueId,
        },
        now
      ),
    },
  };
}

export function recordOccupancyTransitionAction(
  dataset: CanonicalDataset,
  input: {
    unitId: string;
    status: OccupancyState;
    effectiveAt: string;
    note?: string;
    supersedesId?: string;
    correctionReason?: string;
  },
  moduleId: ModuleId = "rebuild"
): ActionResult {
  if (!input.effectiveAt || Number.isNaN(Date.parse(input.effectiveAt))) {
    return { ok: false, dataset, error: "Provide a valid effective date/time." };
  }
  if (input.supersedesId && !input.correctionReason?.trim()) {
    return { ok: false, dataset, error: "Audit corrections require a correction reason." };
  }
  if (input.supersedesId) {
    const original = dataset.occupancyTransitions.find(t => t.id === input.supersedesId);
    if (original?.unitId !== input.unitId || dataset.occupancyTransitions.some(t => t.supersedesId === input.supersedesId)) {
      return { ok: false, dataset, error: "Select a current transition for this unit to correct." };
    }
  }
  const unit = dataset.units.find((u) => u.id === input.unitId);
  if (!unit) return { ok: false, dataset, error: "Unit not found." };

  const now = new Date().toISOString();
  const transitionId = createStableId("occ");
  const record: OccupancyTransitionRecord = {
    id: transitionId,
    unitId: input.unitId,
    status: input.status,
    effectiveAt: new Date(input.effectiveAt).toISOString(),
    recordedAt: now,
    note: input.note?.trim() || undefined,
    supersedesId: input.supersedesId,
    correctionReason: input.correctionReason?.trim() || undefined,
  };

  return {
    ok: true,
    createdId: transitionId,
    dataset: {
      ...dataset,
      occupancyTransitions: [...dataset.occupancyTransitions, record],
      recallLog: appendRecall(
        dataset,
        {
          moduleId,
          action: input.supersedesId ? "occupancy_corrected" : "occupancy_transition",
          summary: `${input.supersedesId ? "Corrected" : "Recorded"} Unit ${unit.label} occupancy -> ${
            record.status
          } (effective ${record.effectiveAt.slice(0, 10)})`,
          entityType: "occupancy",
          entityId: transitionId,
        },
        now
      ),
    },
  };
}
