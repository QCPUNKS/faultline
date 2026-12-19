import { EntryEditor } from "./components/EntryEditor";
import { getEditorEntry, updateEntry, type EntryKind, type OpenEditor } from "./state/entryEditor";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CanonicalDataset,
  DatasetTier,
  DesktopConnectionStatus,
  EntitySelection,
  ModuleId,
  NavSnapshot,
  OccupancyState,
  ReadinessState,
  ViewMode,
  WorkspaceFilters,
  WorkspacePreferences,
} from "./domain/types";
import {
  buildDefaultExpandedIds,
  resetSampleDataset,
  loadDataset,
  loadWorkspacePreferences,
  probeDesktopConnection,
  resetWorkspacePreferences,
  resolveInitialSelection,
  saveDataset,
  saveWorkspacePreferences,
} from "./adapters/dataAdapter";
import {
  buildUnitMetricsIndex,
  exportUnitsCsv,
  filterUnitsCanonical,
} from "./domain/invariants";
import { CATEGORY_META, OCCUPANCY_LABELS, READINESS_LABELS } from "./domain/catalog";
import { getModuleDescriptor, MODULE_REGISTRY } from "./modules/registry";
import {
  addComponentGroupAction,
  addRoomAction,
  applyTemplateAction,
  archiveInstanceAction,
  createIssueAction,
  createUnitAction,
  duplicateUnitAction,
  promoteTrackedInstanceAction,
  recordOccupancyTransitionAction,
  updateGroupConditionAction,
  updateGroupQuantityAction,
  updateInstanceConditionAction,
  updateIssueStatusAction,
  updateUnitAction,
} from "./state/store";
import { TopCommandBar } from "./components/TopCommandBar";
import { ModuleRail } from "./components/ModuleRail";
import { GraphCanvas } from "./components/GraphCanvas";
import { CardsView } from "./components/CardsView";
import { ListView } from "./components/ListView";
import {
  UnitInspector,
  type InspectorTab,
  type UnitInspectorHandle,
} from "./components/UnitInspector";
import { ModuleViews } from "./components/ModuleViews";
import {
  DuplicateModal,
  NewUnitModal,
  ShortcutsModal,
  TemplateModal,
  UnsavedChangesModal,
} from "./components/Modals";

const INITIAL_FILTERS: WorkspaceFilters = {
  query: "",
  buildingId: "all",
  occupancy: "all",
  readiness: "all",
  issueFilter: "all",
  category: "all",
};

export function App() {
  const initialBootstrap = useMemo(() => {
    const loadedPrefs = loadWorkspacePreferences();
    const loadedDataset = loadDataset(loadedPrefs.datasetTier);
    const resolvedSel = resolveInitialSelection(loadedDataset, loadedPrefs.lastSelection);
    const expanded =
      loadedPrefs.expandedNodeIds.length > 0
        ? loadedPrefs.expandedNodeIds
        : buildDefaultExpandedIds(loadedDataset, resolvedSel);
    return {
      prefs: { ...loadedPrefs, expandedNodeIds: expanded },
      dataset: loadedDataset,
      selection: resolvedSel,
    };
  }, []);

  const [prefs, setPrefs] = useState<WorkspacePreferences>(initialBootstrap.prefs);
  const [dataset, setDataset] = useState<CanonicalDataset>(initialBootstrap.dataset);
  const [selection, setSelection] = useState<EntitySelection>(initialBootstrap.selection);
  const [filters, setFilters] = useState<WorkspaceFilters>(INITIAL_FILTERS);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("overview");
  const [inspectorDirty, setInspectorDirty] = useState(false);

  // Deferred navigation action when UnitInspector has unsaved edits
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const inspectorRef = useRef<UnitInspectorHandle | null>(null);

  const [desktopStatus, setDesktopStatus] = useState<DesktopConnectionStatus>({
    mode: "mock_browser",
    appVersion: null,
    message: "Probing desktop IPC…",
    checkedAt: new Date().toISOString(),
  });

  const [navStack, setNavStack] = useState<NavSnapshot[]>(() => [
    {
      moduleId: initialBootstrap.prefs.activeModuleId,
      viewMode: initialBootstrap.prefs.viewMode,
      selection: initialBootstrap.selection,
      label: "Initial View",
      scrollTop: 0,
    },
  ]);
  const [navIndex, setNavIndex] = useState(0);

  // Modals
  const [editTarget, setEditTarget] = useState<{ kind: EntryKind; id: string } | null>(null);
  const editing = editTarget && getEditorEntry(dataset, editTarget.kind, editTarget.id);
  const [showNewUnit, setShowNewUnit] = useState(false);
  const [duplicateUnitId, setDuplicateUnitId] = useState<string | null>(null);
  const [templateUnitId, setTemplateUnitId] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const [saveFailed, setSaveFailed] = useState(false);
  const [lastFilterMs, setLastFilterMs] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  // Sync canonical [data-motion] and [data-density] on <html>
  useEffect(() => {
    document.documentElement.dataset.motion = prefs.reducedMotion;
    document.documentElement.dataset.density = prefs.density;
  }, [prefs.reducedMotion, prefs.density]);

  // Probe the desktop app version on mount
  useEffect(() => {
    let active = true;
    probeDesktopConnection().then((status) => {
      if (active) setDesktopStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace preferences + last selection dynamically
  useEffect(() => {
    saveWorkspacePreferences({ ...prefs, lastSelection: selection });
  }, [prefs, selection]);

  useEffect(() => {
    setSaveFailed(!saveDataset(prefs.datasetTier, dataset));
  }, [prefs.datasetTier, dataset]);

  const buildingsById = useMemo(
    () => new Map(dataset.buildings.map((b) => [b.id, b])),
    [dataset.buildings]
  );

  const { metricsIndex, filteredUnits, elapsedMs } = useMemo(() => {
    const t0 = performance.now();
    const index = buildUnitMetricsIndex(dataset);
    const activeMod = getModuleDescriptor(prefs.activeModuleId);
    const effectiveFilters: WorkspaceFilters = {
      ...filters,
      category:
        activeMod.defaultFilterCategory && filters.category === "all"
          ? activeMod.defaultFilterCategory
          : filters.category,
    };
    const filtered = filterUnitsCanonical(dataset, index, effectiveFilters);
    const elapsed = Number((performance.now() - t0).toFixed(2));
    return { metricsIndex: index, filteredUnits: filtered, elapsedMs: elapsed };
  }, [dataset, filters, prefs.activeModuleId]);

  useEffect(() => {
    setLastFilterMs(elapsedMs);
  }, [elapsedMs]);

  const runGuarded = useCallback(
    (action: () => void) => {
      if (!inspectorDirty) {
        action();
        return;
      }
      setPendingNavAction(() => action);
    },
    [inspectorDirty]
  );

  const pushNavSnapshot = useCallback(
    (nextModule: ModuleId, nextView: ViewMode, nextSel: EntitySelection) => {
      const unit = dataset.units.find((u) => u.id === nextSel.unitId);
      const snap: NavSnapshot = {
        moduleId: nextModule,
        viewMode: nextView,
        selection: nextSel,
        label: unit ? `Unit ${unit.label}` : getModuleDescriptor(nextModule).title,
        scrollTop: 0,
      };
      setNavStack((prev) => {
        const sliced = prev.slice(0, navIndex + 1);
        return [...sliced, snap].slice(-30);
      });
      setNavIndex((prev) => Math.min(prev + 1, 29));
    },
    [dataset.units, navIndex]
  );

  const openEditor: OpenEditor = (kind, id) => runGuarded(() => setEditTarget({ kind, id }));

  const handleSelectEntity = useCallback(
    (patch: Partial<EntitySelection>) => {
      const switchingUnit = patch.unitId !== undefined && patch.unitId !== selection.unitId;
      const commit = () => {
        const nextSel: EntitySelection = { ...selection, ...patch };
        setSelection(nextSel);
        if (nextSel.unitId) {
          setPrefs((p) => {
            const toExpand = [
              nextSel.propertyId,
              nextSel.buildingId,
              nextSel.unitId,
              nextSel.roomId,
              nextSel.groupId,
            ].filter(Boolean) as string[];
            return { ...p, expandedNodeIds: Array.from(new Set([...p.expandedNodeIds, ...toExpand])) };
          });
        }
        if (switchingUnit) {
          pushNavSnapshot(prefs.activeModuleId, prefs.viewMode, nextSel);
        }
      };
      if (switchingUnit) runGuarded(commit);
      else commit();
    },
    [selection, runGuarded, pushNavSnapshot, prefs.activeModuleId, prefs.viewMode]
  );

  const handleSelectUnitById = useCallback(
    (
      unitId: string,
      opts?: { roomId?: string; groupId?: string; instanceId?: string; tab?: InspectorTab }
    ) => {
      const u = dataset.units.find((item) => item.id === unitId);
      if (!u) return;
      const commit = () => {
        const nextSel: EntitySelection = {
          propertyId: u.propertyId,
          buildingId: u.buildingId,
          unitId: u.id,
          roomId: opts?.roomId ?? null,
          groupId: opts?.groupId ?? null,
          instanceId: opts?.instanceId ?? null,
          issueId: null,
        };
        setSelection(nextSel);
        if (opts?.tab) setInspectorTab(opts.tab);
        setPrefs((p) => ({
          ...p,
          expandedNodeIds: Array.from(
            new Set(
              [...p.expandedNodeIds, u.propertyId, u.buildingId, u.id, opts?.roomId, opts?.groupId].filter(
                Boolean
              ) as string[]
            )
          ),
        }));
        pushNavSnapshot(prefs.activeModuleId, prefs.viewMode, nextSel);
      };
      if (unitId !== selection.unitId) runGuarded(commit);
      else commit();
    },
    [dataset.units, selection.unitId, runGuarded, pushNavSnapshot, prefs.activeModuleId, prefs.viewMode]
  );

  const handleSelectModule = useCallback(
    (modId: ModuleId) => {
      runGuarded(() => {
        setPrefs((p) => ({ ...p, activeModuleId: modId }));
        pushNavSnapshot(modId, prefs.viewMode, selection);
      });
    },
    [runGuarded, pushNavSnapshot, prefs.viewMode, selection]
  );

  const handleSetViewMode = useCallback((mode: ViewMode) => {
    setPrefs((p) => ({ ...p, viewMode: mode }));
  }, []);

  const handleBack = useCallback(() => {
    if (navIndex <= 0) return;
    runGuarded(() => {
      const prev = navStack[navIndex - 1];
      setNavIndex(navIndex - 1);
      setSelection(prev.selection);
      setPrefs((p) => ({ ...p, activeModuleId: prev.moduleId, viewMode: prev.viewMode }));
    });
  }, [navIndex, navStack, runGuarded]);

  const handleForward = useCallback(() => {
    if (navIndex >= navStack.length - 1) return;
    runGuarded(() => {
      const next = navStack[navIndex + 1];
      setNavIndex(navIndex + 1);
      setSelection(next.selection);
      setPrefs((p) => ({ ...p, activeModuleId: next.moduleId, viewMode: next.viewMode }));
    });
  }, [navIndex, navStack, runGuarded]);

  // Global keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // Open dialogs own the keyboard; Escape is handled natively by <dialog>.
      if (document.querySelector("dialog[open]")) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        handleSelectModule("recall");
        return;
      }

      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        handleBack();
        return;
      }
      if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        handleForward();
        return;
      }
      if (e.altKey && e.key >= "1" && e.key <= "6") {
        e.preventDefault();
        const mod = MODULE_REGISTRY[Number(e.key) - 1];
        if (mod) handleSelectModule(mod.id);
        return;
      }

      if (isInput) return;

      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts(true);
      } else if (e.key.toLowerCase() === "g") {
        handleSetViewMode("graph");
      } else if (e.key.toLowerCase() === "c") {
        handleSetViewMode("cards");
      } else if (e.key.toLowerCase() === "l") {
        handleSetViewMode("list");
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setShowNewUnit(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBack, handleForward, handleSelectModule, handleSetViewMode]);

  const handleDatasetTierChange = (tier: DatasetTier) => {
    runGuarded(() => {
      const nextData = loadDataset(tier);
      const nextSel = resolveInitialSelection(nextData);
      setDataset(nextData);
      setSelection(nextSel);
      setPrefs((p) => ({
        ...p,
        datasetTier: tier,
        expandedNodeIds: buildDefaultExpandedIds(nextData, nextSel),
        viewMode: tier === "scale_4000" && p.viewMode === "graph" ? "list" : p.viewMode,
      }));
    });
  };

  const moduleBadges = useMemo<Record<ModuleId, number>>(() => {
    let unresolved = 0;
    for (const iss of dataset.issues) {
      if (!iss.archivedAt && iss.status !== "resolved") unresolved += 1;
    }
    let vacantOrTurnover = 0;
    for (const u of dataset.units) {
      if (u.archivedAt) continue;
      const m = metricsIndex.get(u.id);
      if (
        m?.occupancy.currentStatus === "vacant" ||
        u.readiness === "turnover" ||
        u.readiness === "not_ready"
      ) {
        vacantOrTurnover += 1;
      }
    }
    let electricalGroups = 0;
    for (const g of dataset.componentGroups) {
      if (!g.archivedAt && g.category === "electrical") electricalGroups += 1;
    }
    return {
      explorer: dataset.units.filter((u) => !u.archivedAt).length,
      repair: unresolved,
      rebuild: vacantOrTurnover,
      rewire: electricalGroups,
      restock: dataset.componentGroups.filter((g) => !g.archivedAt).length,
      recall: dataset.recallLog.length,
    };
  }, [dataset, metricsIndex]);

  const pinnedUnits = useMemo(
    () =>
      prefs.pinnedUnitIds
        .map((id) => dataset.units.find((u) => u.id === id && !u.archivedAt))
        .filter((u): u is NonNullable<typeof u> => Boolean(u)),
    [prefs.pinnedUnitIds, dataset.units]
  );

  const togglePin = (unitId: string) => {
    setPrefs((p) => {
      const exists = p.pinnedUnitIds.includes(unitId);
      return {
        ...p,
        pinnedUnitIds: exists
          ? p.pinnedUnitIds.filter((id) => id !== unitId)
          : [unitId, ...p.pinnedUnitIds],
      };
    });
  };

  const handleExportCsv = () => {
    const csv = exportUnitsCsv(dataset, metricsIndex);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `faultline-${prefs.datasetTier}-units.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedUnit = dataset.units.find((u) => u.id === selection.unitId) ?? null;
  const selectedBuilding = selectedUnit ? buildingsById.get(selectedUnit.buildingId) ?? null : null;
  const selectedRoom = dataset.rooms.find((r) => r.id === selection.roomId) ?? null;

  const isTriModalModule =
    prefs.activeModuleId === "explorer" || prefs.activeModuleId === "rewire";
  const activeModuleDesc = getModuleDescriptor(prefs.activeModuleId);
  const latestRecall = dataset.recallLog[0] ?? null;

  const renderPanel = (slot: "rail" | "workspace" | "inspector") => {
    if (slot === "rail") {
      return (
        <ModuleRail
          key="rail"
          activeModuleId={prefs.activeModuleId}
          onSelectModule={handleSelectModule}
          moduleBadges={moduleBadges}
          pinnedUnits={pinnedUnits}
          buildingsById={buildingsById}
          metricsIndex={metricsIndex}
          selectedUnitId={selection.unitId}
          onSelectUnit={(id) => handleSelectUnitById(id)}
          onUnpinUnit={togglePin}
          onResetSyntheticData={() => {
            if (!window.confirm("Reset the demo property? Changes you made to the demo will be lost. Your own workspace is not affected.")) return;
            const fresh = resetSampleDataset();
            const freshSel = resolveInitialSelection(fresh);
            setDataset(fresh);
            setSelection(freshSel);
            setPrefs((p) => ({
              ...p,
              datasetTier: "sample_small",
              expandedNodeIds: buildDefaultExpandedIds(fresh, freshSel),
            }));
          }}
          onExportCsv={handleExportCsv}
        />
      );
    }

    if (slot === "inspector") {
      return (
        <UnitInspector
          onEdit={openEditor}
          key="inspector"
          ref={inspectorRef}
          dataset={dataset}
          buildingsById={buildingsById}
          metricsIndex={metricsIndex}
          selection={selection}
          activeTab={inspectorTab}
          onTabChange={setInspectorTab}
          inspectorMode={prefs.inspectorMode}
          onToggleInspectorMode={() =>
            setPrefs((p) => ({
              ...p,
              inspectorMode: p.inspectorMode === "contextual" ? "detail" : "contextual",
            }))
          }
          isPinned={Boolean(selection.unitId && prefs.pinnedUnitIds.includes(selection.unitId))}
          onTogglePin={togglePin}
          onSelectEntity={handleSelectEntity}
          onDirtyChange={setInspectorDirty}
          onOpenNewUnit={() => setShowNewUnit(true)}
          onUpdateUnit={(unitId, patch) => {
            const res = updateUnitAction(dataset, unitId, patch, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onAddRoom={(unitId, roomType, label, notes) => {
            const res = addRoomAction(dataset, unitId, roomType, label, notes, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onAddGroup={(input) => {
            const res = addComponentGroupAction(dataset, input, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onUpdateGroupQty={(groupId, qty) => {
            const res = updateGroupQuantityAction(dataset, groupId, qty, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onUpdateGroupCondition={(groupId, cond) => {
            const res = updateGroupConditionAction(dataset, groupId, cond, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onPromoteInstance={(input) => {
            const res = promoteTrackedInstanceAction(dataset, input, prefs.activeModuleId);
            if (res.ok) {
              setDataset(res.dataset);
              if (res.createdId) {
                setSelection((s) => ({ ...s, instanceId: res.createdId! }));
              }
            }
            return res;
          }}
          onUpdateInstanceCondition={(instanceId, cond) => {
            const res = updateInstanceConditionAction(dataset, instanceId, cond, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onArchiveInstance={(instanceId) => {
            const res = archiveInstanceAction(dataset, instanceId, prefs.activeModuleId);
            if (res.ok) {
              setDataset(res.dataset);
              if (selection.instanceId === instanceId) {
                setSelection((s) => ({ ...s, instanceId: null }));
              }
            }
            return res;
          }}
          onCreateIssue={(input) => {
            const res = createIssueAction(dataset, input, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onUpdateIssueStatus={(issueId, status, resolutionText) => {
            const res = updateIssueStatusAction(
              dataset,
              issueId,
              status,
              resolutionText,
              prefs.activeModuleId
            );
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onRecordOccupancy={(input) => {
            const res = recordOccupancyTransitionAction(dataset, input, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
          onOpenDuplicateModal={(uid) => setDuplicateUnitId(uid)}
          onOpenTemplateModal={(uid) => setTemplateUnitId(uid)}
        />
      );
    }

    return (
      <main key="workspace" className="fl-workspace">
        <div className="fl-workspace-toolbar">
          <div className="fl-toolbar-group">
            <button
              type="button"
              className="fl-btn fl-btn--sm"
              disabled={navIndex <= 0}
              onClick={handleBack}
              aria-label="Back"
              title="Back (Alt+Left)"
            >
              ←
            </button>
            <button
              type="button"
              className="fl-btn fl-btn--sm"
              disabled={navIndex >= navStack.length - 1}
              onClick={handleForward}
              aria-label="Forward"
              title="Forward (Alt+Right)"
            >
              →
            </button>

            <nav className="fl-breadcrumbs" aria-label="Canonical hierarchy breadcrumbs">
              <button
                type="button"
                className="fl-crumb-btn"
                onClick={() =>
                  handleSelectEntity({
                    buildingId: null,
                    unitId: null,
                    roomId: null,
                    groupId: null,
                    instanceId: null,
                  })
                }
              >
                {dataset.properties[0]?.name ?? "Workspace"}
              </button>
              {selectedBuilding && (
                <>
                  <span>/</span>
                  <button
                    type="button"
                    className="fl-crumb-btn"
                    onClick={() =>
                      handleSelectEntity({
                        buildingId: selectedBuilding.id,
                        unitId: null,
                        roomId: null,
                        groupId: null,
                        instanceId: null,
                      })
                    }
                  >
                    {selectedBuilding.code}
                  </button>
                </>
              )}
              {selectedUnit && (
                <>
                  <span>/</span>
                  <button
                    type="button"
                    className="fl-crumb-btn"
                    onClick={() =>
                      handleSelectEntity({
                        unitId: selectedUnit.id,
                        roomId: null,
                        groupId: null,
                        instanceId: null,
                      })
                    }
                  >
                    {selectedUnit.kind === "common_area"
                      ? selectedUnit.label
                      : `Unit ${selectedUnit.label}`}
                  </button>
                </>
              )}
              {selectedRoom && (
                <>
                  <span>/</span>
                  <span style={{ color: "var(--fl-accent)", fontWeight: 600 }}>
                    {selectedRoom.label}
                  </span>
                </>
              )}
            </nav>
          </div>

          {isTriModalModule && (
            <div className="fl-segmented" role="group" aria-label="Workspace view mode">
              {(["graph", "cards", "list"] as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`fl-seg-btn ${prefs.viewMode === mode ? "fl-seg-btn--active" : ""}`}
                  aria-pressed={prefs.viewMode === mode}
                  onClick={() => handleSetViewMode(mode)}
                >
                  {mode === "graph" ? "◈ Graph" : mode === "cards" ? "▣ Cards" : "☰ List"}
                </button>
              ))}
            </div>
          )}
        </div>

        {isTriModalModule && (
          <div className="fl-filter-strip">
            <div className="fl-toolbar-group">
              <select
                className="fl-select"
                aria-label="Filter by building"
                value={filters.buildingId}
                onChange={(e) => setFilters((f) => ({ ...f, buildingId: e.target.value }))}
              >
                <option value="all">All Buildings ({dataset.buildings.length})</option>
                {dataset.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>

              <select
                className="fl-select"
                aria-label="Filter by occupancy"
                value={filters.occupancy}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    occupancy: e.target.value as "all" | OccupancyState,
                  }))
                }
              >
                <option value="all">Occupancy: All</option>
                {(Object.keys(OCCUPANCY_LABELS) as OccupancyState[]).map((o) => (
                  <option key={o} value={o}>
                    {OCCUPANCY_LABELS[o]}
                  </option>
                ))}
              </select>

              <select
                className="fl-select"
                aria-label="Filter by readiness"
                value={filters.readiness}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    readiness: e.target.value as "all" | ReadinessState,
                  }))
                }
              >
                <option value="all">Readiness: All</option>
                {(Object.keys(READINESS_LABELS) as ReadinessState[]).map((r) => (
                  <option key={r} value={r}>
                    {READINESS_LABELS[r]}
                  </option>
                ))}
              </select>

              <select
                className="fl-select"
                aria-label="Filter by issues"
                value={filters.issueFilter}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    issueFilter: e.target.value as WorkspaceFilters["issueFilter"],
                  }))
                }
              >
                <option value="all">Issues: All</option>
                <option value="unresolved">Unresolved Issues</option>
                <option value="critical">High / Critical Issues</option>
                <option value="clean">No Open Issues</option>
              </select>

              <select
                className="fl-select"
                aria-label="Filter by component category"
                value={
                  prefs.activeModuleId === "rewire" && filters.category === "all"
                    ? "electrical"
                    : filters.category
                }
                onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              >
                <option value="all">Category: All</option>
                {Object.values(CATEGORY_META).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              {(filters.query ||
                filters.buildingId !== "all" ||
                filters.occupancy !== "all" ||
                filters.readiness !== "all" ||
                filters.issueFilter !== "all" ||
                filters.category !== "all") && (
                <button
                  type="button"
                  className="fl-btn fl-btn--sm"
                  onClick={() => setFilters(INITIAL_FILTERS)}
                >
                  Clear Filters
                </button>
              )}
            </div>

            <span className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
              {activeModuleDesc.title} • {filteredUnits.length} units • {lastFilterMs}ms
            </span>
          </div>
        )}

        <div className="fl-workspace-stage">
          {!isTriModalModule ? (
            <ModuleViews
              onEdit={openEditor}
              moduleId={prefs.activeModuleId}
              dataset={dataset}
              buildingsById={buildingsById}
              metricsIndex={metricsIndex}
              query={filters.query}
              onJumpToUnit={(uid, opts) => {
                handleSelectUnitById(uid, opts);
              }}
              onQuickIssueStatus={(issueId, status, resText) => {
                const res = updateIssueStatusAction(
                  dataset,
                  issueId,
                  status,
                  resText,
                  prefs.activeModuleId
                );
                if (res.ok) setDataset(res.dataset);
              }}
            />
          ) : prefs.viewMode === "graph" ? (
            <GraphCanvas
              onEdit={openEditor}
              dataset={dataset}
              filteredUnits={filteredUnits}
              metricsIndex={metricsIndex}
              selection={selection}
              expandedNodeIds={prefs.expandedNodeIds}
              viewport={prefs.graphViewport}
              nodePositions={prefs.nodePositions}
              unitPageSize={prefs.graphUnitPageSize}
              onViewportChange={(vp) => setPrefs((p) => ({ ...p, graphViewport: vp }))}
              onToggleExpand={(nodeId) =>
                setPrefs((p) => {
                  const has = p.expandedNodeIds.includes(nodeId);
                  return {
                    ...p,
                    expandedNodeIds: has
                      ? p.expandedNodeIds.filter((id) => id !== nodeId)
                      : [...p.expandedNodeIds, nodeId],
                  };
                })
              }
              onSelectEntity={handleSelectEntity}
              onMoveNode={(nodeId, pos) =>
                setPrefs((p) => ({
                  ...p,
                  nodePositions: { ...p.nodePositions, [nodeId]: pos },
                }))
              }
              onResetNodePositions={() => setPrefs((p) => ({ ...p, nodePositions: {} }))}
              onIncreaseUnitPage={() =>
                setPrefs((p) => ({ ...p, graphUnitPageSize: p.graphUnitPageSize + 18 }))
              }
              onSwitchToList={() => handleSetViewMode("list")}
              onCreateFirstProperty={() => setShowNewUnit(true)}
            />
          ) : prefs.viewMode === "cards" ? (
            <CardsView
              onEdit={openEditor}
              units={filteredUnits}
              buildingsById={buildingsById}
              metricsIndex={metricsIndex}
              selectedUnitId={selection.unitId}
              pinnedUnitIds={prefs.pinnedUnitIds}
              onSelectUnit={(id) => handleSelectUnitById(id)}
              onTogglePin={togglePin}
            />
          ) : (
            <ListView
              onEdit={openEditor}
              units={filteredUnits}
              buildingsById={buildingsById}
              metricsIndex={metricsIndex}
              selectedUnitId={selection.unitId}
              onSelectUnit={(id) => handleSelectUnitById(id)}
            />
          )}
        </div>
      </main>
    );
  };

  const dupSource = duplicateUnitId
    ? dataset.units.find((u) => u.id === duplicateUnitId) ?? null
    : null;
  const tplTarget = templateUnitId
    ? dataset.units.find((u) => u.id === templateUnitId) ?? null
    : null;

  return (
    <div className="fl-shell">
      <TopCommandBar
        searchRef={searchRef}
        query={filters.query}
        onQueryChange={(q) => setFilters((f) => ({ ...f, query: q }))}
        desktopStatus={desktopStatus}
        datasetTier={prefs.datasetTier}
        onDatasetTierChange={handleDatasetTierChange}
        totalUnits={dataset.units.filter((u) => !u.archivedAt).length}
        visibleUnits={filteredUnits.length}
        reducedMotion={prefs.reducedMotion}
        onReducedMotionChange={(reducedMotion) => setPrefs((p) => ({ ...p, reducedMotion }))}
        density={prefs.density}
        onDensityChange={(density) => setPrefs((p) => ({ ...p, density }))}
        onSwapPanels={() =>
          setPrefs((p) => ({
            ...p,
            panelOrder:
              p.panelOrder[0] === "rail"
                ? ["inspector", "workspace", "rail"]
                : ["rail", "workspace", "inspector"],
          }))
        }
        onResetLayout={() => {
          const reset = resetWorkspacePreferences();
          setPrefs({
            ...reset,
            datasetTier: prefs.datasetTier,
            expandedNodeIds: buildDefaultExpandedIds(dataset, selection),
          });
        }}
        onOpenNewUnit={() => setShowNewUnit(true)}
        onOpenHelp={() => setShowShortcuts(true)}
      />

      {saveFailed && (
        <div role="alert" className="fl-alert fl-alert--danger">
          Your latest changes could not be saved on this computer. Export your data before closing, then free up
          storage space.
        </div>
      )}

      <div className="fl-body">{prefs.panelOrder.map((slot) => renderPanel(slot))}</div>

      {/* Persistent RE:CALL live strip in footer with click / Ctrl+J jump */}
      <footer className="fl-footer">
        <button
          type="button"
          className="fl-recall-strip"
          onClick={() => handleSelectModule("recall")}
          title="Open RE:CALL progress journal (Ctrl+J)"
        >
          <span className="fl-recall-code">RE:CALL</span>
          <span className="fl-recall-text">
            {latestRecall
              ? `${latestRecall.timestamp.slice(11, 16)} UTC — ${latestRecall.summary}`
              : "No actions recorded yet — every edit and transition is logged automatically."}
          </span>
        </button>
        <span className="fl-mono" style={{ whiteSpace: "nowrap" }}>
          Ctrl+J Journal · ? Shortcuts
        </span>
      </footer>

      {editTarget && editing && <EntryEditor kind={editTarget.kind} entry={editing}
        onClose={() => setEditTarget(null)}
        onSave={values => {
          const result = updateEntry(dataset, editTarget.kind, editTarget.id, values, prefs.activeModuleId);
          if (result.ok) setDataset(result.dataset);
          return result;
        }} />}
      {showNewUnit && (
        <NewUnitModal
          buildings={dataset.buildings}
          templates={dataset.templates}
          onClose={() => setShowNewUnit(false)}
          onCreate={(input) => {
            const res = createUnitAction(dataset, input, prefs.activeModuleId);
            if (res.ok && res.createdId) {
              setDataset(res.dataset);
              const created = res.dataset.units.find((u) => u.id === res.createdId);
              if (created) {
                const nextSel: EntitySelection = {
                  propertyId: created.propertyId,
                  buildingId: created.buildingId,
                  unitId: created.id,
                  roomId: null,
                  groupId: null,
                  instanceId: null,
                  issueId: null,
                };
                setSelection(nextSel);
                setPrefs((p) => ({
                  ...p,
                  expandedNodeIds: Array.from(
                    new Set([...p.expandedNodeIds, created.propertyId, created.buildingId, created.id])
                  ),
                }));
                setInspectorTab("overview");
              }
            }
            return res;
          }}
        />
      )}

      {dupSource && (
        <DuplicateModal
          sourceUnit={dupSource}
          buildings={dataset.buildings}
          onClose={() => setDuplicateUnitId(null)}
          onDuplicate={(srcId, bldgId, label) => {
            const res = duplicateUnitAction(dataset, srcId, bldgId, label, prefs.activeModuleId);
            if (res.ok && res.createdId) {
              setDataset(res.dataset);
              const created = res.dataset.units.find((u) => u.id === res.createdId);
              if (created) {
                setSelection({
                  propertyId: created.propertyId,
                  buildingId: created.buildingId,
                  unitId: created.id,
                  roomId: null,
                  groupId: null,
                  instanceId: null,
                  issueId: null,
                });
              }
            }
            return res;
          }}
        />
      )}

      {tplTarget && (
        <TemplateModal
          unit={tplTarget}
          templates={dataset.templates}
          onClose={() => setTemplateUnitId(null)}
          onApply={(uid, tid) => {
            const res = applyTemplateAction(dataset, uid, tid, prefs.activeModuleId);
            if (res.ok) setDataset(res.dataset);
            return res;
          }}
        />
      )}

      {pendingNavAction && (
        <UnsavedChangesModal
          onSaveAndContinue={() => {
            const ok = inspectorRef.current?.saveOverviewDraft() ?? false;
            if (ok) {
              const fn = pendingNavAction;
              setPendingNavAction(null);
              setInspectorDirty(false);
              fn();
            } else {
              setPendingNavAction(null);
            }
          }}
          onDiscardAndContinue={() => {
            inspectorRef.current?.discardOverviewDraft();
            const fn = pendingNavAction;
            setPendingNavAction(null);
            setInspectorDirty(false);
            fn();
          }}
          onKeepEditing={() => setPendingNavAction(null)}
        />
      )}

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}

// Created By: Jevante Boxley 