import { invoke } from "@tauri-apps/api/core";
import type {
  CanonicalDataset,
  DatasetTier,
  DesktopConnectionStatus,
  EntitySelection,
  MotionPreference,
  WorkspacePreferences,
} from "../domain/types";
import { createDatasetForTier } from "../domain/fixtures";

/** Tiers that persist. The generated 200 and 4,000 unit demos are rebuilt on every load. */
const DATASET_STORAGE_KEYS: Partial<Record<DatasetTier, string>> = {
  sample_small: "faultline.v3.mockDataset.sample_small",
  empty: "faultline.v3.dataset.workspace",
};
const DATASET_COLLECTIONS = [
  "properties",
  "buildings",
  "units",
  "rooms",
  "componentGroups",
  "componentInstances",
  "occupancyTransitions",
  "issues",
  "templates",
  "recallLog",
] as const satisfies readonly (keyof CanonicalDataset)[];
const PREFS_STORAGE_KEY = "faultline.v3.workspacePreferences";

export const DEFAULT_PREFERENCES: WorkspacePreferences = {
  activeModuleId: "explorer",
  viewMode: "graph",
  datasetTier: "sample_small",
  density: "comfortable",
  pinnedUnitIds: [],
  panelOrder: ["rail", "workspace", "inspector"],
  inspectorMode: "contextual",
  reducedMotion: "system",
  graphViewport: { x: 36, y: 32, zoom: 1 },
  expandedNodeIds: [],
  nodePositions: {},
  graphUnitPageSize: 18,
};

/**
 * Dynamically resolves initial selection from persisted prefs -> first available property/building/unit -> empty.
 * Contains no hardcoded property or unit IDs.
 */
export function resolveInitialSelection(
  dataset: CanonicalDataset,
  persisted?: EntitySelection
): EntitySelection {
  if (persisted?.unitId) {
    const unit = dataset.units.find((u) => u.id === persisted.unitId && !u.archivedAt);
    if (unit) {
      const room = persisted.roomId
        ? dataset.rooms.find((r) => r.id === persisted.roomId && r.unitId === unit.id && !r.archivedAt)
        : undefined;
      const group = persisted.groupId
        ? dataset.componentGroups.find(
            (g) => g.id === persisted.groupId && g.unitId === unit.id && !g.archivedAt
          )
        : undefined;
      const inst = persisted.instanceId
        ? dataset.componentInstances.find(
            (i) => i.id === persisted.instanceId && i.unitId === unit.id && !i.archivedAt
          )
        : undefined;
      return {
        propertyId: unit.propertyId,
        buildingId: unit.buildingId,
        unitId: unit.id,
        roomId: room?.id ?? null,
        groupId: group?.id ?? null,
        instanceId: inst?.id ?? null,
        issueId: null,
      };
    }
  }

  const firstProp = dataset.properties.find((p) => !p.archivedAt) ?? null;
  const firstBldg = firstProp
    ? dataset.buildings.find((b) => b.propertyId === firstProp.id && !b.archivedAt) ?? null
    : null;
  const firstUnit = firstBldg
    ? dataset.units.find((u) => u.buildingId === firstBldg.id && !u.archivedAt) ?? null
    : dataset.units.find((u) => !u.archivedAt) ?? null;
  const firstRoom = firstUnit
    ? dataset.rooms.find((r) => r.unitId === firstUnit.id && !r.archivedAt) ?? null
    : null;
  const firstGroup = firstRoom
    ? dataset.componentGroups.find((g) => g.roomId === firstRoom.id && !g.archivedAt) ?? null
    : null;
  const firstInstance = firstGroup
    ? dataset.componentInstances.find((i) => i.groupId === firstGroup.id && !i.archivedAt) ?? null
    : null;

  return {
    propertyId: firstProp?.id ?? null,
    buildingId: firstBldg?.id ?? null,
    unitId: firstUnit?.id ?? null,
    roomId: firstRoom?.id ?? null,
    groupId: firstGroup?.id ?? null,
    instanceId: firstInstance?.id ?? null,
    issueId: null,
  };
}

/**
 * Derives default expanded branch IDs dynamically from the first active selection path.
 */
export function buildDefaultExpandedIds(
  dataset: CanonicalDataset,
  selection: EntitySelection
): string[] {
  const ids = [
    selection.propertyId,
    selection.buildingId,
    selection.unitId,
    selection.roomId,
    selection.groupId,
  ].filter(Boolean) as string[];
  if (ids.length === 0 && dataset.properties[0]) {
    ids.push(dataset.properties[0].id);
  }
  return Array.from(new Set(ids));
}

/**
 * Calls the versioned desktop-v1 contract: `invoke<string>("app_version_v1", {})`.
 */
export async function probeDesktopConnection(): Promise<DesktopConnectionStatus> {
  const checkedAt = new Date().toISOString();
  try {
    const version = await invoke<string>("app_version_v1", {});
    return {
      mode: "live_ipc",
      appVersion: version,
      message: `LIVE · v${version}`,
      checkedAt,
    };
  } catch {
    return {
      mode: "mock_browser",
      appVersion: null,
      message: "Browser Preview · IPC Offline",
      checkedAt,
    };
  }
}

function normalizeMotion(raw: unknown): MotionPreference {
  if (raw === "system" || raw === "full" || raw === "reduced" || raw === "off") return raw;
  if (raw === "on") return "reduced";
  return "system";
}

function normalizeTier(raw: unknown): DatasetTier {
  if (raw === "sample_small" || raw === "scale_200" || raw === "scale_4000" || raw === "empty") {
    return raw;
  }
  return "sample_small";
}

export function loadWorkspacePreferences(): WorkspacePreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<WorkspacePreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      datasetTier: normalizeTier(parsed.datasetTier),
      reducedMotion: normalizeMotion(parsed.reducedMotion),
      density: parsed.density === "compact" ? "compact" : "comfortable",
      graphViewport: {
        ...DEFAULT_PREFERENCES.graphViewport,
        ...(parsed.graphViewport ?? {}),
      },
      panelOrder:
        Array.isArray(parsed.panelOrder) && parsed.panelOrder.length === 3
          ? parsed.panelOrder
          : DEFAULT_PREFERENCES.panelOrder,
      expandedNodeIds: Array.isArray(parsed.expandedNodeIds)
        ? parsed.expandedNodeIds
        : DEFAULT_PREFERENCES.expandedNodeIds,
      pinnedUnitIds: Array.isArray(parsed.pinnedUnitIds)
        ? parsed.pinnedUnitIds
        : DEFAULT_PREFERENCES.pinnedUnitIds,
      nodePositions:
        parsed.nodePositions && typeof parsed.nodePositions === "object"
          ? parsed.nodePositions
          : {},
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveWorkspacePreferences(prefs: WorkspacePreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetWorkspacePreferences(): WorkspacePreferences {
  try {
    window.localStorage.removeItem(PREFS_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return { ...DEFAULT_PREFERENCES };
}

function isCompleteDataset(value: unknown): value is CanonicalDataset {
  if (!value || typeof value !== "object") return false;
  return DATASET_COLLECTIONS.every((key) => Array.isArray(Reflect.get(value, key)));
}

/**
 * Loads a saved dataset. Unreadable saved data is copied to a recovery key before
 * falling back, because the next save overwrites the original.
 */
export function loadDataset(tier: DatasetTier): CanonicalDataset {
  const storageKey = DATASET_STORAGE_KEYS[tier];
  if (!storageKey) return createDatasetForTier(tier);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey);
    if (!raw) return createDatasetForTier(tier);
    const parsed: unknown = JSON.parse(raw);
    if (isCompleteDataset(parsed)) return parsed;
  } catch {
    // Fall through to recovery
  }
  if (raw) {
    try {
      window.localStorage.setItem(`${storageKey}.recovery.${Date.now()}`, raw);
    } catch {
      // Storage is unavailable or full; saveDataset reports that to the user
    }
  }
  return createDatasetForTier(tier);
}

/** Returns false when the data could not be written, so the UI can warn instead of losing work silently. */
export function saveDataset(tier: DatasetTier, dataset: CanonicalDataset): boolean {
  const storageKey = DATASET_STORAGE_KEYS[tier];
  if (!storageKey) return true;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(dataset));
    return true;
  } catch {
    return false;
  }
}

export function resetSampleDataset(): CanonicalDataset {
  return createDatasetForTier("sample_small");
}
