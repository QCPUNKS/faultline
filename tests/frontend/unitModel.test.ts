import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUnitMetricsIndex,
  computeGroupCounts,
  computeRoomDiscrepancy,
  deriveOccupancySummary,
  deriveUnitMetrics,
  exportUnitsCsv,
  filterUnitsCanonical,
  validateGroupQuantityChange,
  validateUnitLabelUnique,
} from "../../src/domain/invariants";
import { createEmptyDataset, createScaleDataset, createWalkthroughDataset } from "../../src/domain/fixtures";
import { resolveInitialSelection } from "../../src/adapters/dataAdapter";
import {
  addComponentGroupAction,
  applyTemplateAction,
  archiveInstanceAction,
  createIssueAction,
  createUnitAction,
  duplicateUnitAction,
  promoteTrackedInstanceAction,
  recordOccupancyTransitionAction,
  updateGroupQuantityAction,
  updateIssueStatusAction,
  updateUnitAction,
} from "../../src/state/store";

test("1. Unknown vs zero quantity semantics are strictly preserved", () => {
  const ds = createWalkthroughDataset();
  const unknownGroup = ds.componentGroups.find((g) => g.id === "grp-203-bed1-outlets");
  assert.ok(unknownGroup);
  assert.equal(unknownGroup.totalQuantity, null);

  const countsUnknown = computeGroupCounts(unknownGroup, ds.componentInstances);
  assert.equal(countsUnknown.totalQuantity, null);
  assert.equal(countsUnknown.untrackedCount, null);

  // Explicit 0 is distinct from null (unknown)
  const zeroRes = updateGroupQuantityAction(ds, unknownGroup.id, 0);
  assert.equal(zeroRes.ok, true);
  const updatedGroup = zeroRes.dataset.componentGroups.find((g) => g.id === unknownGroup.id)!;
  assert.equal(updatedGroup.totalQuantity, 0);
  const countsZero = computeGroupCounts(updatedGroup, zeroRes.dataset.componentInstances);
  assert.equal(countsZero.totalQuantity, 0);
  assert.equal(countsZero.untrackedCount, 0);
});

test("2. Duplicate unit labels allowed across different buildings, blocked within same building", () => {
  const ds = createWalkthroughDataset();
  // Unit 203 already exists in BOTH Building A (bldg-north) and Building B (bldg-south)
  const inNorth = validateUnitLabelUnique(ds.units, "bldg-north", "203");
  assert.equal(inNorth.ok, false);

  const inSouth = validateUnitLabelUnique(ds.units, "bldg-south", "203");
  assert.equal(inSouth.ok, false);

  // Creating "104" in Building B is valid even though Building A has Unit 104
  const crossBldg = createUnitAction(ds, {
    buildingId: "bldg-south",
    label: "104",
    kind: "unit",
    bedroomCount: 1,
    bathroomCount: 1,
    readiness: "ready",
    initialOccupancy: "vacant",
  });
  assert.equal(crossBldg.ok, true);
});

test("3. Invalid quantities and room counts are rejected", () => {
  const ds = createWalkthroughDataset();
  const grp = ds.componentGroups.find((g) => g.id === "grp-203-kit-std")!;
  assert.equal(validateGroupQuantityChange(grp, ds.componentInstances, -1).ok, false);
  assert.equal(validateGroupQuantityChange(grp, ds.componentInstances, 1.5).ok, false);
  assert.equal(validateGroupQuantityChange(grp, ds.componentInstances, Number.NaN).ok, false);

  const badBath = updateUnitAction(ds, "unit-a-203", { bathroomCount: 1.3 });
  assert.equal(badBath.ok, false);
  const halfBath = updateUnitAction(ds, "unit-a-203", { bathroomCount: 2.5 });
  assert.equal(halfBath.ok, true);
});

test("4. Tracked instance count constraint prevents dropping total below tracked count until archived", () => {
  const ds = createWalkthroughDataset();
  // Unit 203 kitchen GFCI has totalQuantity=2 and 1 active tracked instance ("Kitchen outlet beside sink")
  const gfci = ds.componentGroups.find((g) => g.id === "grp-203-kit-gfci")!;
  const breakdown = computeGroupCounts(gfci, ds.componentInstances);
  assert.equal(breakdown.totalQuantity, 2);
  assert.equal(breakdown.trackedCount, 1);
  assert.equal(breakdown.untrackedCount, 1); // Never double-counted!

  // Dropping to 0 while 1 tracked instance exists MUST fail
  const blocked = updateGroupQuantityAction(ds, gfci.id, 0);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error ?? "", /tracked instance/i);

  // Archiving the tracked instance preserves its record & issues and unblocks reducing quantity to 0
  const archived = archiveInstanceAction(ds, "inst-203-sink-gfci");
  assert.equal(archived.ok, true);
  assert.ok(archived.dataset.componentInstances.find((i) => i.id === "inst-203-sink-gfci")?.archivedAt);
  // Unresolved issue tied to the instance must NOT disappear!
  assert.ok(archived.dataset.issues.find((iss) => iss.id === "iss-203-gfci-1" && !iss.archivedAt));

  const nowAllowed = updateGroupQuantityAction(archived.dataset, gfci.id, 0);
  assert.equal(nowAllowed.ok, true);
});

test("5. Custom categories, functional types, and typed attributes work without schema migration", () => {
  const ds = createWalkthroughDataset();
  const res = addComponentGroupAction(ds, {
    unitId: "unit-a-203",
    roomId: "room-203-living",
    category: "low_voltage_custom",
    functionalType: "submeter_telemetry_node",
    totalQuantity: 1,
    attributes: { voltageDc: 24, firmware: "v3.1" },
  });
  assert.equal(res.ok, true);
  const added = res.dataset.componentGroups.find((g) => g.id === res.createdId)!;
  assert.equal(added.category, "low_voltage_custom");
  assert.equal(added.attributes.voltageDc, 24);
});

test("6. Multiple issues per component + resolution preserves history and keeps condition independent", () => {
  const ds = createWalkthroughDataset();
  const secondIssue = createIssueAction(ds, {
    unitId: "unit-a-203",
    roomId: "room-203-kitchen",
    groupId: "grp-203-kit-gfci",
    instanceId: "inst-203-sink-gfci",
    title: "Faceplate cracked at lower screw",
    description: "Replace ivory wall plate during GFCI swap.",
    priority: "low",
  });
  assert.equal(secondIssue.ok, true);

  const beforeMetrics = deriveUnitMetrics(secondIssue.dataset, "unit-a-203");
  assert.equal(beforeMetrics.unresolvedIssueCount, 2);

  // Resolving an issue MUST NOT silently change component condition from "faulty"
  const resolved = updateIssueStatusAction(
    secondIssue.dataset,
    "iss-203-gfci-1",
    "resolved",
    "Replaced 20A GFCI receptacle and verified trip test."
  );
  assert.equal(resolved.ok, true);

  const afterMetrics = deriveUnitMetrics(resolved.dataset, "unit-a-203");
  assert.equal(afterMetrics.unresolvedIssueCount, 1);
  assert.equal(afterMetrics.resolvedIssueCount, 2);

  const inst = resolved.dataset.componentInstances.find((i) => i.id === "inst-203-sink-gfci")!;
  assert.equal(inst.condition, "faulty");
});

test("7. Occupancy transition ordering, vacancy duration, and audit-trailed corrections", () => {
  const ds = createWalkthroughDataset();
  // Unit 203 switches vacant on 2026-12-01, then occupied on 2026-12-07
  const toVacant = recordOccupancyTransitionAction(ds, {
    unitId: "unit-a-203",
    status: "vacant",
    effectiveAt: "2026-12-01T12:00:00.000Z",
    note: "Keys turned in.",
  });
  assert.equal(toVacant.ok, true);

  const vacSummary = deriveOccupancySummary(
    toVacant.dataset.occupancyTransitions.filter((t) => t.unitId === "unit-a-203"),
    "2026-12-06T12:00:00.000Z"
  );
  assert.equal(vacSummary.currentStatus, "vacant");
  assert.equal(vacSummary.vacancyDays, 5);

  // Audit-trailed correction supersedes the vacant timestamp without deleting the original record
  const corrected = recordOccupancyTransitionAction(toVacant.dataset, {
    unitId: "unit-a-203",
    status: "vacant",
    effectiveAt: "2026-11-29T12:00:00.000Z",
    note: "Corrected effective move-out date.",
    supersedesId: toVacant.createdId,
    correctionReason: "Key drop log showed Nov 29.",
  });
  assert.equal(corrected.ok, true);
  assert.equal(
    corrected.dataset.occupancyTransitions.filter((t) => t.unitId === "unit-a-203").length,
    4
  );

  const corrSummary = deriveOccupancySummary(
    corrected.dataset.occupancyTransitions.filter((t) => t.unitId === "unit-a-203"),
    "2026-12-06T12:00:00.000Z"
  );
  assert.equal(corrSummary.vacancyDays, 7);
  assert.equal(corrSummary.supersededIds.has(toVacant.createdId!), true);

  // Later occupied transition keeps full history intact
  const toOccupied = recordOccupancyTransitionAction(corrected.dataset, {
    unitId: "unit-a-203",
    status: "occupied",
    effectiveAt: "2026-12-08T12:00:00.000Z",
  });
  const occSummary = deriveOccupancySummary(
    toOccupied.dataset.occupancyTransitions.filter((t) => t.unitId === "unit-a-203"),
    "2026-12-09T12:00:00.000Z"
  );
  assert.equal(occSummary.currentStatus, "occupied");
  assert.equal(occSummary.vacancyDays, null);
  assert.equal(occSummary.effectiveTimeline.length, 4);
});

test("8. Unit composition duplication and template cloning isolate history, IDs, and issues", () => {
  const ds = createWalkthroughDataset();
  const dup = duplicateUnitAction(ds, "unit-a-203", "bldg-north", "203B");
  assert.equal(dup.ok, true);
  const newUnitId = dup.createdId!;

  // Rooms & component groups copied with fresh IDs
  const newRooms = dup.dataset.rooms.filter((r) => r.unitId === newUnitId);
  const srcRooms = ds.rooms.filter((r) => r.unitId === "unit-a-203");
  assert.equal(newRooms.length, srcRooms.length);
  assert.ok(newRooms.every((nr) => !srcRooms.some((sr) => sr.id === nr.id)));

  // Occupancy transitions, issues, and tracked instances MUST NOT be copied
  assert.equal(dup.dataset.occupancyTransitions.filter((t) => t.unitId === newUnitId).length, 0);
  assert.equal(dup.dataset.issues.filter((i) => i.unitId === newUnitId).length, 0);
  assert.equal(dup.dataset.componentInstances.filter((i) => i.unitId === newUnitId).length, 0);
});

test("9. Room discrepancy detection displays mismatches without overwriting user-entered counts", () => {
  const ds = createWalkthroughDataset();
  const edited = updateUnitAction(ds, "unit-a-203", { bedroomCount: 3 });
  assert.equal(edited.ok, true);
  const unit = edited.dataset.units.find((u) => u.id === "unit-a-203")!;
  const rooms = edited.dataset.rooms.filter((r) => r.unitId === "unit-a-203");
  const disc = computeRoomDiscrepancy(unit, rooms);
  assert.equal(disc.hasDiscrepancy, true);
  assert.equal(unit.bedroomCount, 3); // Not overwritten!
  assert.equal(disc.surveyedBedrooms, 2);
});

test("10. Promote tracked instance bumps totalQuantity if needed so tracked <= total holds", () => {
  const ds = createWalkthroughDataset();
  const res = promoteTrackedInstanceAction(ds, {
    groupId: "grp-203-kit-range",
    locationLabel: "Kitchen east alcove stove",
    condition: "good",
  });
  assert.equal(res.ok, true);
  const grp = res.dataset.componentGroups.find((g) => g.id === "grp-203-kit-range")!;
  const counts = computeGroupCounts(grp, res.dataset.componentInstances);
  assert.equal(counts.totalQuantity, 1);
  assert.equal(counts.trackedCount, 1);
  assert.equal(counts.untrackedCount, 0);
});

test("11. CSV export includes stable IDs and location labels", () => {
  const ds = createWalkthroughDataset();
  const index = buildUnitMetricsIndex(ds);
  const csv = exportUnitsCsv(ds, index);
  assert.match(csv, /unit_id,building_id,building_code,unit_label/);
  assert.match(csv, /unit-a-203,bldg-north,BLDG-A,203/);
});

test("12. Synthetic 200-unit and 4,000-unit datasets synchronize metrics and filter fast", () => {
  const t200Start = performance.now();
  const ds200 = createScaleDataset(200);
  const idx200 = buildUnitMetricsIndex(ds200);
  const filtered200 = filterUnitsCanonical(ds200, idx200, {
    query: "203",
    buildingId: "all",
    occupancy: "all",
    readiness: "all",
    issueFilter: "all",
    category: "all",
  });
  const ms200 = Number((performance.now() - t200Start).toFixed(2));
  assert.equal(ds200.units.length, 200);
  assert.ok(filtered200.some((u) => u.id === "unit-a-203"));

  const t4kStart = performance.now();
  const ds4k = createScaleDataset(4000);
  const t4kGenEnd = performance.now();
  const idx4k = buildUnitMetricsIndex(ds4k);
  const filtered4k = filterUnitsCanonical(ds4k, idx4k, {
    query: "GFCI",
    buildingId: "all",
    occupancy: "vacant",
    readiness: "all",
    issueFilter: "unresolved",
    category: "all",
  });
  const t4kEnd = performance.now();

  assert.equal(ds4k.units.length, 4000);
  assert.equal(idx4k.size, 4000);
  assert.ok(filtered4k.length > 0);

  console.log(
    `[PERF] 200-unit gen+index+filter=${ms200}ms | 4,000-unit gen=${(t4kGenEnd - t4kStart).toFixed(
      2
    )}ms, index+filter=${(t4kEnd - t4kGenEnd).toFixed(2)}ms (matched=${filtered4k.length})`
  );
});

test("13. Property-agnostic initial selection & empty-workspace first-run unit creation", () => {
  const empty = createEmptyDataset();
  const selEmpty = resolveInitialSelection(empty);
  assert.equal(selEmpty.propertyId, null);
  assert.equal(selEmpty.unitId, null);

  // Creating first unit in an empty workspace auto-initializes a root property & building
  const created = createUnitAction(empty, {
    buildingId: "",
    label: "101",
    kind: "unit",
    bedroomCount: 1,
    bathroomCount: 1,
    readiness: "ready",
    initialOccupancy: "vacant",
  });
  assert.equal(created.ok, true);
  assert.equal(created.dataset.properties.length, 1);
  assert.equal(created.dataset.buildings.length, 1);
  assert.equal(created.dataset.units.length, 1);

  const selResolved = resolveInitialSelection(created.dataset);
  assert.equal(selResolved.unitId, created.createdId);

  const named = createUnitAction(empty, {
    buildingId: "",
    propertyName: "  Example Property  ",
    buildingName: "North Tower",
    label: "101",
    kind: "unit",
    bedroomCount: null,
    bathroomCount: null,
    readiness: "unknown",
    initialOccupancy: "unknown",
  });
  assert.equal(named.dataset.properties[0].name, "Example Property");
  assert.equal(named.dataset.buildings[0].name, "North Tower");
});

test("Entry editors retain identity and links, log changes and reject invalid quantities atomically", async () => {
  const { getEditorEntry, getEditorFields, updateEntry } = await import("../../src/state/entryEditor");
  const data = createWalkthroughDataset();
  const tracked = data.componentInstances[0];
  const records = { property: data.properties[0], building: data.buildings[0], unit: data.units[0],
    room: data.rooms[0], group: data.componentGroups.find(g => g.id === tracked.groupId)!,
    instance: tracked, issue: data.issues[0] };
  for (const kind of Object.keys(records) as Array<keyof typeof records>) {
    const record = records[kind];
    const values = new FormData();
    for (const field of getEditorFields(kind)) values.set(field.key, String(Reflect.get(record, field.key) ?? ""));
    values.set("notes", "Edited from inventory");
    const result = updateEntry(data, kind, record.id, values, "explorer");
    assert.equal(result.ok, true, result.error);
    const saved = getEditorEntry(result.dataset, kind, record.id)!;
    assert.equal(saved.notes, "Edited from inventory");
    assert.equal(saved.createdAt, record.createdAt);
    assert.equal(result.dataset.recallLog[0].entityId, record.id);
    assert.equal(result.dataset.issues[0].instanceId, data.issues[0].instanceId);
    if (kind === "group") {
      values.set("totalQuantity", "0");
      const invalid = updateEntry(data, kind, record.id, values, "explorer");
      assert.equal(invalid.ok, false);
      assert.equal(invalid.dataset, data);
      values.set("totalQuantity", "");
      assert.equal(updateEntry(data, kind, record.id, values, "explorer").dataset.componentGroups.find(g => g.id === record.id)?.totalQuantity, null);
    }
  }
});

test("Future-dated occupancy is scheduled and does not change the current status", () => {
  const ds = createWalkthroughDataset();
  const scheduled = recordOccupancyTransitionAction(ds, {
    unitId: "unit-a-203",
    status: "vacant",
    effectiveAt: "2027-06-01T00:00:00.000Z",
  }).dataset.occupancyTransitions.filter((t) => t.unitId === "unit-a-203");
  assert.equal(deriveOccupancySummary(scheduled, "2026-12-16T00:00:00.000Z").currentStatus, "occupied");
  assert.equal(deriveOccupancySummary(scheduled, "2027-06-02T00:00:00.000Z").currentStatus, "vacant");
});

test("Duplicating into another property uses that building's property", () => {
  const ds = createWalkthroughDataset();
  const building = { ...ds.buildings[0], id: "other-building", propertyId: "other-property" };
  const res = duplicateUnitAction({ ...ds, buildings: [...ds.buildings, building] }, "unit-a-203", building.id, "1");
  assert.equal(res.dataset.units.find((u) => u.id === res.createdId)?.propertyId, "other-property");
  assert.equal(duplicateUnitAction(ds, "unit-a-203", "missing", "1").ok, false);
});

test("Applying the same template twice is rejected without adding rooms", () => {
  const ds = createWalkthroughDataset();
  const unit = ds.units.find((u) => !u.templateRef)!;
  const first = applyTemplateAction(ds, unit.id, ds.templates[0].id);
  const second = applyTemplateAction(first.dataset, unit.id, ds.templates[0].id);
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(second.dataset.rooms.length, first.dataset.rooms.length);
});

test("Reopening an issue clears its resolution but keeps it in the notes", () => {
  const ds = createWalkthroughDataset();
  const resolved = ds.issues.find((i) => i.status === "resolved")!;
  const reopened = updateIssueStatusAction(ds, resolved.id, "open").dataset.issues.find((i) => i.id === resolved.id)!;
  assert.equal(reopened.resolvedAt, undefined);
  assert.equal(reopened.resolutionText, undefined);
  assert.ok(reopened.notes.includes(resolved.resolutionText!));
});

test("CSV export neutralizes spreadsheet formulas", () => {
  const ds = createWalkthroughDataset();
  const units = [{ ...ds.units[0], label: '=HYPERLINK("http://example.com")' }];
  const csv = exportUnitsCsv({ ...ds, units }, buildUnitMetricsIndex(ds));
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(!/(^|,)"?=/m.test(csv));
});
