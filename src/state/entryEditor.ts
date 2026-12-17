import type { CanonicalDataset, ModuleId } from "../domain/types";
import { CONDITION_LABELS, PRIORITY_LABELS, READINESS_LABELS, ROOM_TYPE_LABELS } from "../domain/catalog";
import { validateGroupQuantityChange } from "../domain/invariants";
import { appendRecall, updateUnitAction, type ActionResult } from "./store";

type Field = { key: string; label: string; required?: boolean; step?: number; options?: Record<string, string>; multiline?: boolean };
const notes: Field = { key: "notes", label: "Notes", multiline: true };
const identity: Field[] = [{ key: "name", label: "Name", required: true }, { key: "code", label: "Code", required: true }];
const condition: Field = { key: "condition", label: "Condition", options: CONDITION_LABELS };
const equipment: Field[] = [condition, ...["brand", "model", "serial"].map(key => ({ key, label: key[0].toUpperCase() + key.slice(1) })), notes];

export const editorFields = {
  property: [...identity, notes],
  building: [...identity, { key: "floors", label: "Floors", step: 1, required: true }, notes],
  unit: [{ key: "label", label: "Unit or common area label", required: true }, { key: "floor", label: "Floor" },
    { key: "bedroomCount", label: "Bedrooms (blank if unknown)", step: 1 }, { key: "bathroomCount", label: "Bathrooms (blank if unknown)", step: 0.5 },
    { key: "readiness", label: "Maintenance readiness", options: READINESS_LABELS }, notes],
  room: [{ key: "label", label: "Room label", required: true }, { key: "roomType", label: "Room type", options: ROOM_TYPE_LABELS }, notes],
  group: [{ key: "category", label: "Category", required: true }, { key: "functionalType", label: "Functional type", required: true },
    { key: "subtype", label: "Subtype" }, { key: "totalQuantity", label: "Total quantity (blank if unknown)", step: 1 }, ...equipment],
  instance: [{ key: "locationLabel", label: "Location label", required: true }, ...equipment],
  issue: [{ key: "title", label: "Issue title", required: true }, { key: "description", label: "Description", multiline: true },
    { key: "priority", label: "Priority", options: PRIORITY_LABELS }, notes],
} satisfies Record<string, Field[]>;

export type EntryKind = keyof typeof editorFields;
export type OpenEditor = (kind: EntryKind, id: string) => void;
const tables = { property: "properties", building: "buildings", unit: "units", room: "rooms", group: "componentGroups", instance: "componentInstances", issue: "issues" } as const;

export function getEditorEntry(dataset: CanonicalDataset, kind: EntryKind, id: string) {
  return dataset[tables[kind]].find(row => row.id === id && !row.archivedAt);
}

export function updateEntry(dataset: CanonicalDataset, kind: EntryKind, id: string, values: FormData, moduleId: ModuleId): ActionResult {
  const entry = getEditorEntry(dataset, kind, id);
  if (!entry) return { ok: false, dataset, error: "This entry is no longer available." };
  const patch: Record<string, string | number | null> = {};
  const fields: Field[] = editorFields[kind];
  for (const field of fields) {
    const value = String(values.get(field.key) ?? "").trim();
    if (field.required && !value) return { ok: false, dataset, error: `Enter a value for ${field.label}.` };
    if (field.options && !Object.hasOwn(field.options, value)) return { ok: false, dataset, error: `Choose a valid ${field.label}.` };
    if (field.step) {
      const number = value === "" ? null : Number(value);
      if (number !== null && (number < 0 || !Number.isSafeInteger(number / field.step))) {
        return { ok: false, dataset, error: `Enter a nonnegative ${field.label} in steps of ${field.step}.` };
      }
      patch[field.key] = number;
    } else {
      patch[field.key] = value;
    }
  }
  if (kind === "unit") return updateUnitAction(dataset, id, patch, moduleId);
  if (kind === "group" && "totalQuantity" in entry) {
    const check = validateGroupQuantityChange(entry, dataset.componentInstances, patch.totalQuantity as number | null);
    if (!check.ok) return { ok: false, dataset, error: check.error };
  }
  const now = new Date().toISOString();
  const table = tables[kind];
  const name = patch.title ?? patch.label ?? patch.locationLabel ?? patch.functionalType ?? patch.name;
  return { ok: true, dataset: { ...dataset,
    [table]: dataset[table].map(row => row.id === id ? { ...row, ...patch, updatedAt: now } : row),
    recallLog: appendRecall(dataset, { moduleId, action: kind + "_updated", entityType: kind, entityId: id, summary: `Edited ${kind} “${name}”` }, now),
  } };
}

export function getEditorFields(kind: EntryKind): Field[] { return editorFields[kind]; }
