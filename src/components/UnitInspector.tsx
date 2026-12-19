import { EditButton } from "./EntryEditor";
import type { OpenEditor } from "../state/entryEditor";
import { useEffect, useImperativeHandle, useMemo, useState, forwardRef } from "react";
import type { CSSProperties } from "react";
import type {
  BuildingRecord,
  CanonicalDataset,
  ComponentCategory,
  ConditionState,
  EntitySelection,
  IssuePriority,
  IssueStatus,
  OccupancyState,
  ReadinessState,
  RoomType,
  UnitDerivedMetrics,
} from "../domain/types";
import {
  CATEGORY_META,
  CONDITION_LABELS,
  formatFunctionalType,
  getCategoryMeta,
  INITIAL_COMPONENT_CATALOG,
  ISSUE_STATUS_LABELS,
  OCCUPANCY_LABELS,
  PRIORITY_LABELS,
  READINESS_LABELS,
  ROOM_TYPE_LABELS,
} from "../domain/catalog";
import { computeGroupCounts } from "../domain/invariants";
import {
  BathIcon,
  BedIcon,
  FixtureIcon,
  conditionGlyph,
  conditionTokenVars,
  IssueIcon,
} from "./Icons";
import { OccupancyTimelineBar } from "./OccupancyTimelineBar";

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export type InspectorTab = "overview" | "components" | "issues" | "occupancy";

export interface UnitInspectorHandle {
  saveOverviewDraft: () => boolean;
  discardOverviewDraft: () => void;
}

interface UnitInspectorProps {
  onEdit: OpenEditor;
  dataset: CanonicalDataset;
  buildingsById: Map<string, BuildingRecord>;
  metricsIndex: Map<string, UnitDerivedMetrics>;
  selection: EntitySelection;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  inspectorMode: "contextual" | "detail";
  onToggleInspectorMode: () => void;
  isPinned: boolean;
  onTogglePin: (unitId: string) => void;
  onSelectEntity: (patch: Partial<EntitySelection>) => void;
  onDirtyChange: (dirty: boolean) => void;
  onOpenNewUnit: () => void;
  onUpdateUnit: (
    unitId: string,
    patch: {
      label?: string;
      floor?: string;
      bedroomCount?: number | null;
      bathroomCount?: number | null;
      readiness?: ReadinessState;
      notes?: string;
    }
  ) => { ok: boolean; error?: string };
  onAddRoom: (unitId: string, roomType: RoomType, label: string, notes: string) => { ok: boolean; error?: string };
  onAddGroup: (input: {
    unitId: string;
    roomId: string;
    category: ComponentCategory;
    functionalType: string;
    subtype?: string;
    totalQuantity: number | null;
    condition?: ConditionState;
    attributes?: Record<string, string | number | boolean>;
    notes?: string;
  }) => { ok: boolean; error?: string };
  onUpdateGroupQty: (groupId: string, qty: number | null) => { ok: boolean; error?: string };
  onUpdateGroupCondition: (groupId: string, condition: ConditionState) => { ok: boolean; error?: string };
  onPromoteInstance: (input: {
    groupId: string;
    locationLabel: string;
    condition: ConditionState;
    notes: string;
  }) => { ok: boolean; error?: string };
  onUpdateInstanceCondition: (instanceId: string, condition: ConditionState) => { ok: boolean; error?: string };
  onArchiveInstance: (instanceId: string) => { ok: boolean; error?: string };
  onCreateIssue: (input: {
    unitId: string;
    roomId?: string;
    groupId?: string;
    instanceId?: string;
    title: string;
    description: string;
    priority: IssuePriority;
    notes?: string;
  }) => { ok: boolean; error?: string };
  onUpdateIssueStatus: (
    issueId: string,
    status: IssueStatus,
    resolutionText?: string
  ) => { ok: boolean; error?: string };
  onRecordOccupancy: (input: {
    unitId: string;
    status: OccupancyState;
    effectiveAt: string;
    note?: string;
    supersedesId?: string;
    correctionReason?: string;
  }) => { ok: boolean; error?: string };
  onOpenDuplicateModal: (unitId: string) => void;
  onOpenTemplateModal: (unitId: string) => void;
}

export const UnitInspector = forwardRef<UnitInspectorHandle, UnitInspectorProps>(function UnitInspector(
  {
    dataset,
    onEdit,
  buildingsById,
    metricsIndex,
    selection,
    activeTab,
    onTabChange,
    inspectorMode,
    onToggleInspectorMode,
    isPinned,
    onTogglePin,
    onSelectEntity,
    onDirtyChange,
    onOpenNewUnit,
    onUpdateUnit,
    onAddRoom,
    onAddGroup,
    onUpdateGroupQty,
    onUpdateGroupCondition,
    onPromoteInstance,
    onUpdateInstanceCondition,
    onArchiveInstance,
    onCreateIssue,
    onUpdateIssueStatus,
    onRecordOccupancy,
    onOpenDuplicateModal,
    onOpenTemplateModal,
  },
  ref
) {
  const unit = useMemo(
    () => dataset.units.find((u) => u.id === selection.unitId && !u.archivedAt) ?? null,
    [dataset.units, selection.unitId]
  );
  const bldg = unit ? buildingsById.get(unit.buildingId) ?? null : null;
  const metrics = unit ? metricsIndex.get(unit.id) ?? null : null;

  const unitRooms = useMemo(
    () => (unit ? dataset.rooms.filter((r) => r.unitId === unit.id && !r.archivedAt) : []),
    [dataset.rooms, unit]
  );
  const unitGroups = useMemo(
    () => (unit ? dataset.componentGroups.filter((g) => g.unitId === unit.id && !g.archivedAt) : []),
    [dataset.componentGroups, unit]
  );
  const unitInstances = useMemo(
    () => (unit ? dataset.componentInstances.filter((i) => i.unitId === unit.id && !i.archivedAt) : []),
    [dataset.componentInstances, unit]
  );
  const unitIssues = useMemo(
    () => (unit ? dataset.issues.filter((i) => i.unitId === unit.id && !i.archivedAt) : []),
    [dataset.issues, unit]
  );
  const unitTransitions = useMemo(
    () => (unit ? dataset.occupancyTransitions.filter((t) => t.unitId === unit.id) : []),
    [dataset.occupancyTransitions, unit]
  );

  // Unit overview draft form with explicit unsaved-changes tracking
  const [draftLabel, setDraftLabel] = useState("");
  const [draftFloor, setDraftFloor] = useState("");
  const [draftBeds, setDraftBeds] = useState("");
  const [draftBaths, setDraftBaths] = useState("");
  const [draftReadiness, setDraftReadiness] = useState<ReadinessState>("unknown");
  const [draftNotes, setDraftNotes] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "danger" | "info"; text: string } | null>(null);

  // Non-automatic post-resolution condition prompt
  const [postResolvePrompt, setPostResolvePrompt] = useState<{
    targetKind: "group" | "instance";
    targetId: string;
    targetName: string;
    currentCondition: ConditionState;
  } | null>(null);

  // Room add form
  const [newRoomType, setNewRoomType] = useState<RoomType>("kitchen");
  const [newRoomLabel, setNewRoomLabel] = useState("");

  // Bulk component add form
  const [targetRoomId, setTargetRoomId] = useState("");
  const [compCategory, setCompCategory] = useState<string>("electrical");
  const [customCategory, setCustomCategory] = useState("");
  const [compType, setCompType] = useState("standard_outlet");
  const [customType, setCustomType] = useState("");
  const [compSubtype, setCompSubtype] = useState("");
  const [compFuelType, setCompFuelType] = useState("electric");
  const [compQtyStr, setCompQtyStr] = useState("2");
  const [compQtyUnknown, setCompQtyUnknown] = useState(false);

  // Promote instance state (opened via "+ Track Individual" OR clicking any dashed SlotGrid socket!)
  const [promoteGroupId, setPromoteGroupId] = useState<string | null>(null);
  const [promoteSlotIndex, setPromoteSlotIndex] = useState<number | null>(null);
  const [promoteLoc, setPromoteLoc] = useState("");
  const [promoteCond, setPromoteCond] = useState<ConditionState>("faulty");
  const [promoteNotes, setPromoteNotes] = useState("");

  // Confirm archive instance state
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  // New issue form
  const [issueTargetType, setIssueTargetType] = useState<"unit" | "group" | "instance">("instance");
  const [issueTargetId, setIssueTargetId] = useState("");
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDesc, setIssueDesc] = useState("");
  const [issuePriority, setIssuePriority] = useState<IssuePriority>("high");
  const [resolvingIssueId, setResolvingIssueId] = useState<string | null>(null);
  const [resolutionDraft, setResolutionDraft] = useState("");

  // Occupancy transition & audit correction form
  const [occStatus, setOccStatus] = useState<OccupancyState>("vacant");
  const [occEffective, setOccEffective] = useState(() => localDateTime(new Date().toISOString()));
  const [occNote, setOccNote] = useState("");
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");

  useEffect(() => {
    if (!unit) {
      onDirtyChange(false);
      return;
    }
    setDraftLabel(unit.label);
    setDraftFloor(unit.floor ?? "");
    setDraftBeds(unit.bedroomCount === null ? "" : String(unit.bedroomCount));
    setDraftBaths(unit.bathroomCount === null ? "" : String(unit.bathroomCount));
    setDraftReadiness(unit.readiness);
    setDraftNotes(unit.notes);
    setFeedback(null);
    setPostResolvePrompt(null);
    onDirtyChange(false);
  }, [unit?.id, unit?.updatedAt]);

  useEffect(() => {
    if (selection.roomId && unitRooms.some((r) => r.id === selection.roomId)) {
      setTargetRoomId(selection.roomId);
    } else if (unitRooms.length > 0 && !unitRooms.some((r) => r.id === targetRoomId)) {
      setTargetRoomId(unitRooms[0].id);
    }
  }, [selection.roomId, unitRooms]);

  useEffect(() => {
    if (selection.instanceId) {
      setIssueTargetType("instance");
      setIssueTargetId(selection.instanceId);
    } else if (selection.groupId) {
      setIssueTargetType("group");
      setIssueTargetId(selection.groupId);
    } else if (unitInstances.length > 0) {
      setIssueTargetType("instance");
      setIssueTargetId(unitInstances[0].id);
    } else if (unitGroups.length > 0) {
      setIssueTargetType("group");
      setIssueTargetId(unitGroups[0].id);
    } else {
      setIssueTargetType("unit");
      setIssueTargetId("");
    }
  }, [selection.instanceId, selection.groupId, unit?.id]);

  const isOverviewDirty = useMemo(() => {
    if (!unit) return false;
    return (
      draftLabel !== unit.label ||
      draftFloor !== (unit.floor ?? "") ||
      draftBeds !== (unit.bedroomCount === null ? "" : String(unit.bedroomCount)) ||
      draftBaths !== (unit.bathroomCount === null ? "" : String(unit.bathroomCount)) ||
      draftReadiness !== unit.readiness ||
      draftNotes !== unit.notes
    );
  }, [unit, draftLabel, draftFloor, draftBeds, draftBaths, draftReadiness, draftNotes]);

  useEffect(() => {
    onDirtyChange(isOverviewDirty);
  }, [isOverviewDirty, onDirtyChange]);

  function performSaveOverview(): boolean {
    if (!unit) return false;
    const bedVal = draftBeds.trim() === "" ? null : Number(draftBeds);
    const bathVal = draftBaths.trim() === "" ? null : Number(draftBaths);
    const res = onUpdateUnit(unit.id, {
      label: draftLabel,
      floor: draftFloor,
      bedroomCount: bedVal,
      bathroomCount: bathVal,
      readiness: draftReadiness,
      notes: draftNotes,
    });
    if (res.ok) {
      setFeedback({ tone: "ok", text: "Unit profile saved." });
      return true;
    }
    setFeedback({ tone: "danger", text: res.error ?? "Failed to update unit." });
    return false;
  }

  function performDiscardOverview() {
    if (!unit) return;
    setDraftLabel(unit.label);
    setDraftFloor(unit.floor ?? "");
    setDraftBeds(unit.bedroomCount === null ? "" : String(unit.bedroomCount));
    setDraftBaths(unit.bathroomCount === null ? "" : String(unit.bathroomCount));
    setDraftReadiness(unit.readiness);
    setDraftNotes(unit.notes);
    setFeedback({ tone: "info", text: "Reverted unsaved edits." });
  }

  useImperativeHandle(ref, () => ({
    saveOverviewDraft: performSaveOverview,
    discardOverviewDraft: performDiscardOverview,
  }));

  const catalogForCategory = useMemo(
    () => INITIAL_COMPONENT_CATALOG.filter((item) => item.category === compCategory),
    [compCategory]
  );

  useEffect(() => { setCorrectingId(null); setCorrectionReason(""); setOccNote(""); }, [unit?.id]);

  // Generic property-agnostic empty / unselected state
  if (!unit || !metrics) {
    const hasAnyUnits = dataset.units.some((u) => !u.archivedAt);
    return (
      <aside
        className={`fl-inspector ${inspectorMode === "detail" ? "fl-inspector--detail" : ""}`}
        aria-label="Contextual Inspector"
      >
        <div className="fl-inspector-head fl-fault">
          <strong style={{ color: "var(--fl-text-1)" }}>Contextual Inspector</strong>
          <span style={{ fontSize: 12.5, color: "var(--fl-text-3)" }}>
            {hasAnyUnits
              ? "Select any unit, common area, room, component group, or tracked fixture from Graph, Cards, or List."
              : "No units recorded yet. Create your first unit to start surveying rooms, components, occupancy, and issues."}
          </span>
        </div>
        <div className="fl-inspector-body">
          <div className="fl-panel">
            <div className="fl-panel-title">
              {hasAnyUnits ? "// READY FOR SELECTION" : "// FIRST-RUN SETUP"}
            </div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--fl-text-2)" }}>
              {hasAnyUnits
                ? "Use Graph, Cards, or Compact List—or press / or Ctrl+K to jump straight to any unit, room, component type, or issue."
                : "Find structure among the chaos. Start by adding a unit or common area, optionally seeded from a reusable composition template."}
            </p>
            {selection.propertyId && <EditButton kind="property" id={selection.propertyId} label="property" onEdit={onEdit} />}
            {selection.buildingId && <EditButton kind="building" id={selection.buildingId} label="building" onEdit={onEdit} />}
            <button type="button" className="fl-btn fl-btn--primary" onClick={onOpenNewUnit}>
              + Create Unit / Common Area
            </button>
          </div>
        </div>
      </aside>
    );
  }

  function handleSaveOverview(e: React.FormEvent) {
    e.preventDefault();
    performSaveOverview();
  }

  function handleAddRoomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!unit) return;
    const label = newRoomLabel.trim() || ROOM_TYPE_LABELS[newRoomType];
    const res = onAddRoom(unit.id, newRoomType, label, "");
    if (res.ok) {
      setNewRoomLabel("");
      setFeedback({ tone: "ok", text: `Added room "${label}".` });
    } else {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to add room." });
    }
  }

  function handleAddGroupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!unit || !targetRoomId) {
      setFeedback({ tone: "danger", text: "Add or select a room first." });
      return;
    }
    const finalCat = compCategory === "__custom__" ? customCategory.trim() : compCategory;
    const finalType = compType === "__custom__" ? customType.trim() : compType;
    const qty = compQtyUnknown ? null : Number(compQtyStr);
    const attrs: Record<string, string | number | boolean> = {};
    if (finalType === "range_oven" || finalType === "dryer" || finalType === "water_heater") {
      attrs.fuelType = compFuelType;
    }
    if (finalType === "lg_wall_mount_hvac") {
      attrs.mode = "heat_and_ac";
      attrs.hardwareFamily = "LG Wall Mount";
    }
    const res = onAddGroup({
      unitId: unit.id,
      roomId: targetRoomId,
      category: finalCat,
      functionalType: finalType,
      subtype: compSubtype.trim() || undefined,
      totalQuantity: qty,
      attributes: attrs,
    });
    if (res.ok) {
      setCompSubtype("");
      setCustomType("");
      setFeedback({
        tone: "ok",
        text: `Added ${formatFunctionalType(finalType)} (${qty === null ? "Unknown qty" : `Qty ${qty}`}).`,
      });
    } else {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to add component group." });
    }
  }

  function handlePromoteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!promoteGroupId) return;
    const res = onPromoteInstance({
      groupId: promoteGroupId,
      locationLabel: promoteLoc,
      condition: promoteCond,
      notes: promoteNotes,
    });
    if (res.ok) {
      setPromoteGroupId(null);
      setPromoteSlotIndex(null);
      setPromoteLoc("");
      setPromoteNotes("");
      setFeedback({ tone: "ok", text: "Promoted individually tracked fixture." });
    } else {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to promote fixture." });
    }
  }

  function handleCreateIssueSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!unit) return;
    let roomId: string | undefined;
    let groupId: string | undefined;
    let instanceId: string | undefined;

    if (issueTargetType === "instance" && issueTargetId) {
      const inst = unitInstances.find((i) => i.id === issueTargetId);
      if (inst) {
        roomId = inst.roomId;
        groupId = inst.groupId;
        instanceId = inst.id;
      }
    } else if (issueTargetType === "group" && issueTargetId) {
      const grp = unitGroups.find((g) => g.id === issueTargetId);
      if (grp) {
        roomId = grp.roomId;
        groupId = grp.id;
      }
    }

    const res = onCreateIssue({
      unitId: unit.id,
      roomId,
      groupId,
      instanceId,
      title: issueTitle,
      description: issueDesc,
      priority: issuePriority,
    });
    if (res.ok) {
      setIssueTitle("");
      setIssueDesc("");
      setFeedback({ tone: "ok", text: "Issue logged; counts synchronized across Graph, Cards, and List." });
    } else {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to log issue." });
    }
  }

  function handleConfirmResolve(issueId: string) {
    const issue = unitIssues.find((i) => i.id === issueId);
    const res = onUpdateIssueStatus(issueId, "resolved", resolutionDraft);
    if (!res.ok) {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to resolve issue." });
      return;
    }
    setResolvingIssueId(null);
    setResolutionDraft("");
    setFeedback({ tone: "ok", text: "Issue resolved (history retained)." });

    // Non-automatic post-resolution condition check
    if (issue?.instanceId) {
      const inst = unitInstances.find((i) => i.id === issue.instanceId);
      if (inst && (inst.condition === "faulty" || inst.condition === "needs_attention" || inst.condition === "out_of_service")) {
        setPostResolvePrompt({
          targetKind: "instance",
          targetId: inst.id,
          targetName: inst.locationLabel,
          currentCondition: inst.condition,
        });
        return;
      }
    }
    if (issue?.groupId) {
      const grp = unitGroups.find((g) => g.id === issue.groupId);
      if (grp && (grp.condition === "faulty" || grp.condition === "needs_attention" || grp.condition === "out_of_service")) {
        setPostResolvePrompt({
          targetKind: "group",
          targetId: grp.id,
          targetName: formatFunctionalType(grp.functionalType),
          currentCondition: grp.condition,
        });
      }
    }
  }

  function handleRecordOccupancySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!unit) return;
    const originalTransition = dataset.occupancyTransitions.find(t => t.id === correctingId);
    const res = onRecordOccupancy({
      unitId: unit.id,
      status: occStatus,
      effectiveAt: correctingId && originalTransition && occEffective === localDateTime(originalTransition.effectiveAt)
        ? originalTransition.effectiveAt : occEffective,
      note: occNote,
      supersedesId: correctingId ?? undefined,
      correctionReason: correctingId ? correctionReason : undefined,
    });
    if (res.ok) {
      setOccNote("");
      setCorrectingId(null);
      setCorrectionReason("");
      setFeedback({
        tone: "ok",
        text: correctingId
          ? "Audit-trailed occupancy correction saved."
          : `Occupancy transition (${occStatus}) recorded.`,
      });
    } else {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to record occupancy transition." });
    }
  }

  const occSummary = metrics.occupancy;

  return (
    <aside
      className={`fl-inspector ${inspectorMode === "detail" ? "fl-inspector--detail" : ""}`}
      aria-label={`Inspector for ${unit.kind === "common_area" ? unit.label : `Unit ${unit.label}`}`}
    >
      <div
        className="fl-inspector-head fl-fault"
        style={{ "--hue": "var(--fl-loc-unit)" } as CSSProperties}
      >
        <div className="fl-row-between">
          <div>
            <div className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
              {bldg?.code ?? "BLDG"} • {unit.id}
            </div>
            <div
              style={{
                font: "600 var(--fl-fs-display)/var(--fl-lh-display) var(--fl-font-display)",
                letterSpacing: "var(--fl-tracking-tight)",
                color: "var(--fl-text-1)",
              }}
            >
              {unit.kind === "common_area" ? unit.label : `Unit ${unit.label}`}
            </div>
          </div>
          <div className="fl-row">
            <button
              type="button"
              className={`fl-btn fl-btn--sm ${isPinned ? "fl-btn--active" : ""}`}
              onClick={() => onTogglePin(unit.id)}
              title="Pin unit to rail"
            >
              {isPinned ? "★ Pinned" : "☆ Pin"}
            </button>
            <button
              type="button"
              className="fl-btn fl-btn--sm"
              onClick={onToggleInspectorMode}
              title="Switch between Contextual Inspector and Full Detail Editor"
            >
              {inspectorMode === "detail" ? "◧ Contextual" : "◨ Full Detail"}
            </button>
          </div>
        </div>

        <div className="fl-row">
          <span
            className={`fl-pill fl-pill--${
              occSummary.currentStatus === "vacant"
                ? "vacant"
                : occSummary.currentStatus === "occupied"
                  ? "occupied"
                  : "neutral"
            }`}
          >
            {occSummary.currentStatus === "occupied"
              ? "● "
              : occSummary.currentStatus === "vacant"
                ? "○ "
                : "◌ "}
            {OCCUPANCY_LABELS[occSummary.currentStatus]}
            {occSummary.vacancyDays !== null ? ` (${occSummary.vacancyDays}d)` : ""}
          </span>
          <span className="fl-pill fl-pill--info">
            Readiness: {READINESS_LABELS[unit.readiness]}
          </span>
          <span className={`fl-pill fl-pill--${metrics.unresolvedIssueCount > 0 ? "danger" : "ok"}`}>
            {metrics.unresolvedIssueCount > 0
              ? `▲ ${metrics.unresolvedIssueCount} Open`
              : "✓ Clear"}
          </span>
        </div>

        <div className="fl-row">
          <EditButton kind="unit" id={unit.id} label={unit.label} onEdit={onEdit} />
          <button className="fl-btn fl-btn--sm" onClick={() => onEdit("building", unit.buildingId)}>Edit building</button>
          <button className="fl-btn fl-btn--sm" onClick={() => onEdit("property", unit.propertyId)}>Edit property</button>
          <button
            type="button"
            className="fl-btn fl-btn--sm"
            onClick={() => onOpenDuplicateModal(unit.id)}
          >
            ⧉ Duplicate Composition
          </button>
          <button
            type="button"
            className="fl-btn fl-btn--sm"
            onClick={() => onOpenTemplateModal(unit.id)}
          >
            ⊞ Apply Template
          </button>
        </div>
      </div>

      <div className="fl-inspector-tabs" role="tablist" aria-label="Unit inspector sections">
        {(
          [
            { id: "overview", label: `Overview (${unitRooms.length}R)` },
            { id: "components", label: `Components (${unitGroups.length})` },
            { id: "issues", label: `Issues (${metrics.unresolvedIssueCount}/${unitIssues.length})` },
            { id: "occupancy", label: `Occupancy (${occSummary.effectiveTimeline.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`fl-tab-btn ${activeTab === tab.id ? "fl-tab-btn--active" : ""}`}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="fl-inspector-body">
        {feedback && (
          <div className={`fl-alert fl-alert--${feedback.tone}`} role="status">
            <span>{feedback.text}</span>
            <button
              type="button"
              className="fl-btn fl-btn--ghost fl-btn--sm"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        {/* Non-automatic Post-Resolution Condition Prompt */}
        {postResolvePrompt && (
          <div className="fl-alert fl-alert--warn" role="status">
            <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
              <span>
                <strong>{postResolvePrompt.targetName}</strong> condition is still{" "}
                <strong>{CONDITION_LABELS[postResolvePrompt.currentCondition]}</strong> (resolving an issue never changes condition automatically).
              </span>
              <div className="fl-row">
                <button
                  type="button"
                  className="fl-btn fl-btn--primary fl-btn--sm"
                  onClick={() => {
                    if (postResolvePrompt.targetKind === "instance") {
                      onUpdateInstanceCondition(postResolvePrompt.targetId, "good");
                    } else {
                      onUpdateGroupCondition(postResolvePrompt.targetId, "good");
                    }
                    setPostResolvePrompt(null);
                    setFeedback({
                      tone: "ok",
                      text: `Updated ${postResolvePrompt.targetName} condition to Good.`,
                    });
                  }}
                >
                  Set to Good
                </button>
                <button
                  type="button"
                  className="fl-btn fl-btn--sm"
                  onClick={() => setPostResolvePrompt(null)}
                >
                  Keep {CONDITION_LABELS[postResolvePrompt.currentCondition]}
                </button>
              </div>
            </div>
          </div>
        )}

        {isOverviewDirty && (
          <div className="fl-alert fl-alert--warn">
            <span>
              <strong>Unsaved unit edits.</strong> Save or discard before navigating away.
            </span>
          </div>
        )}

        {metrics.discrepancy.hasDiscrepancy && (
          <div className="fl-alert fl-alert--warn">
            <div>
              <strong>Survey Discrepancy (non-destructive):</strong>
              {metrics.discrepancy.messages.map((msg, idx) => (
                <div key={idx}>{msg}</div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 1: OVERVIEW — 3-up CountTile + OccupancyTimeline preview + Profile + Rooms */}
        {activeTab === "overview" && (
          <>
            <div className="fl-count-tiles" aria-label="Unit summary metrics">
              <div
                className="fl-count-tile"
                style={{ "--tile-soft": "var(--fl-accent-soft)" } as CSSProperties}
              >
                <span style={{ color: "var(--fl-accent)" }}>
                  <BedIcon />
                </span>
                <span className="fl-count-tile-val">
                  {unit.kind === "common_area" ? "—" : unit.bedroomCount ?? "?"}
                </span>
                <span className="fl-count-tile-lbl">Bedrooms</span>
              </div>

              <div
                className="fl-count-tile"
                style={{ "--tile-soft": "var(--fl-cat-plumbing-soft)" } as CSSProperties}
              >
                <span style={{ color: "var(--fl-cat-plumbing)" }}>
                  <BathIcon />
                </span>
                <span className="fl-count-tile-val">
                  {unit.kind === "common_area" ? "—" : unit.bathroomCount ?? "?"}
                </span>
                <span className="fl-count-tile-lbl">Bathrooms</span>
              </div>

              <div
                className={`fl-count-tile ${
                  metrics.unresolvedIssueCount > 0 ? "fl-count-tile--danger" : ""
                }`}
              >
                <span
                  style={{
                    color: metrics.unresolvedIssueCount > 0 ? "var(--fl-danger)" : "var(--fl-text-3)",
                  }}
                >
                  <IssueIcon />
                </span>
                <span className="fl-count-tile-val">{metrics.unresolvedIssueCount}</span>
                <span className="fl-count-tile-lbl">Open Issues</span>
              </div>
            </div>

            <div className="fl-panel">
              <div className="fl-panel-title">
                <span>// OCCUPANCY TIMELINE</span>
                <button
                  type="button"
                  className="fl-btn fl-btn--ghost fl-btn--sm"
                  onClick={() => onTabChange("occupancy")}
                >
                  Manage →
                </button>
              </div>
              <OccupancyTimelineBar summary={occSummary} compact />
            </div>

            <form className="fl-panel" onSubmit={handleSaveOverview}>
              <div className="fl-panel-title">
                <span>// UNIT COMPOSITION PROFILE</span>
                <span className="fl-mono">NO SQ FT REQUIRED</span>
              </div>

              <div className="fl-field-grid">
                <div className="fl-field">
                  <label htmlFor="unit-label-input">Unit Label (unique in building)</label>
                  <input
                    id="unit-label-input"
                    className="fl-input"
                    value={draftLabel}
                    onChange={(e) => setDraftLabel(e.target.value)}
                  />
                </div>
                <div className="fl-field">
                  <label htmlFor="unit-floor-input">Floor (optional)</label>
                  <input
                    id="unit-floor-input"
                    className="fl-input"
                    value={draftFloor}
                    onChange={(e) => setDraftFloor(e.target.value)}
                    placeholder="e.g. 2"
                  />
                </div>
                <div className="fl-field">
                  <label htmlFor="unit-beds-input">Bedrooms (blank = unknown)</label>
                  <input
                    id="unit-beds-input"
                    type="number"
                    min="0"
                    step="1"
                    className="fl-input"
                    value={draftBeds}
                    onChange={(e) => setDraftBeds(e.target.value)}
                    placeholder="Unknown"
                  />
                </div>
                <div className="fl-field">
                  <label htmlFor="unit-baths-input">Bathrooms (0.5 steps allowed)</label>
                  <input
                    id="unit-baths-input"
                    type="number"
                    min="0"
                    step="0.5"
                    className="fl-input"
                    value={draftBaths}
                    onChange={(e) => setDraftBaths(e.target.value)}
                    placeholder="e.g. 1.5"
                  />
                </div>
              </div>

              <div className="fl-field">
                <label htmlFor="unit-readiness-select">Maintenance Readiness (separate from occupancy)</label>
                <select
                  id="unit-readiness-select"
                  className="fl-select"
                  value={draftReadiness}
                  onChange={(e) => setDraftReadiness(e.target.value as ReadinessState)}
                >
                  {(Object.keys(READINESS_LABELS) as ReadinessState[]).map((r) => (
                    <option key={r} value={r}>
                      {READINESS_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fl-field">
                <label htmlFor="unit-notes-input">Notes</label>
                <textarea
                  id="unit-notes-input"
                  className="fl-textarea"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                />
              </div>

              <div className="fl-row">
                <button
                  type="submit"
                  className="fl-btn fl-btn--primary"
                  disabled={!isOverviewDirty}
                >
                  Save Profile
                </button>
                <button
                  type="button"
                  className="fl-btn"
                  disabled={!isOverviewDirty}
                  onClick={performDiscardOverview}
                >
                  Discard
                </button>
              </div>
            </form>

            <div className="fl-panel">
              <div className="fl-panel-title">
                <span>// SURVEYED ROOMS ({unitRooms.length})</span>
              </div>
              {unitRooms.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--fl-text-3)" }}>
                  No rooms surveyed yet. Add rooms below or apply a composition template.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {unitRooms.map((room) => {
                    const rGroups = unitGroups.filter((g) => g.roomId === room.id);
                    const rOpen = unitIssues.filter(
                      (i) => i.roomId === room.id && i.status !== "resolved"
                    ).length;
                    const isSel = selection.roomId === room.id;
                    return (
                      <div
                        key={room.id}
                        className="fl-group-item"
                        style={{
                          borderColor: isSel ? "var(--fl-accent)" : undefined,
                        }}
                      >
                        <div className="fl-row-between">
                          <div>
                            <strong style={{ color: "var(--fl-text-1)" }}>{room.label}</strong>{" "}
                            <span className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                              [{ROOM_TYPE_LABELS[room.roomType]}]
                            </span>
                          </div>
                          <div className="fl-row">
                            <EditButton kind="room" id={room.id} label={room.label} onEdit={onEdit} />
                            <span className="fl-pill fl-pill--neutral">{rGroups.length} grp</span>
                            {rOpen > 0 && <span className="fl-pill fl-pill--danger">▲ {rOpen}</span>}
                            <button
                              type="button"
                              className="fl-btn fl-btn--sm"
                              onClick={() => {
                                onSelectEntity({ roomId: room.id, groupId: null, instanceId: null });
                                onTabChange("components");
                              }}
                            >
                              Inspect →
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handleAddRoomSubmit} className="fl-row" style={{ marginTop: 4 }}>
                <select
                  className="fl-select"
                  aria-label="New room type"
                  value={newRoomType}
                  onChange={(e) => setNewRoomType(e.target.value as RoomType)}
                >
                  {(Object.keys(ROOM_TYPE_LABELS) as RoomType[]).map((rt) => (
                    <option key={rt} value={rt}>
                      {ROOM_TYPE_LABELS[rt]}
                    </option>
                  ))}
                </select>
                <input
                  className="fl-input"
                  style={{ flex: 1 }}
                  placeholder="Room label (e.g. Kitchen, Primary Bedroom)"
                  value={newRoomLabel}
                  onChange={(e) => setNewRoomLabel(e.target.value)}
                />
                <button type="submit" className="fl-btn fl-btn--primary">
                  + Room
                </button>
              </form>
            </div>
          </>
        )}

        {/* TAB 2: COMPONENTS + INTERACTIVE SLOTGRID */}
        {activeTab === "components" && (
          <>
            <form className="fl-panel" onSubmit={handleAddGroupSubmit}>
              <div className="fl-panel-title">
                <span>// BULK ADD COMPONENT GROUP</span>
                <span className="fl-mono">UNKNOWN ≠ 0</span>
              </div>

              <div className="fl-field-grid">
                <div className="fl-field">
                  <label htmlFor="bulk-room">Room</label>
                  <select
                    id="bulk-room"
                    className="fl-select"
                    value={targetRoomId}
                    onChange={(e) => setTargetRoomId(e.target.value)}
                  >
                    {unitRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fl-field">
                  <label htmlFor="bulk-cat">Category</label>
                  <select
                    id="bulk-cat"
                    className="fl-select"
                    value={compCategory}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCompCategory(next);
                      const first = INITIAL_COMPONENT_CATALOG.find((i) => i.category === next);
                      setCompType(first ? first.functionalType : "__custom__");
                    }}
                  >
                    {Object.values(CATEGORY_META).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom Category…</option>
                  </select>
                </div>

                {compCategory === "__custom__" && (
                  <div className="fl-field">
                    <label htmlFor="bulk-custom-cat">Custom Category Name</label>
                    <input
                      id="bulk-custom-cat"
                      className="fl-input"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="e.g. Low-Voltage Telemetry"
                    />
                  </div>
                )}

                <div className="fl-field">
                  <label htmlFor="bulk-type">Functional Type</label>
                  <select
                    id="bulk-type"
                    className="fl-select"
                    value={compType}
                    onChange={(e) => setCompType(e.target.value)}
                  >
                    {catalogForCategory.map((item) => (
                      <option key={item.functionalType} value={item.functionalType}>
                        {item.label}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom Functional Type…</option>
                  </select>
                </div>

                {compType === "__custom__" && (
                  <div className="fl-field">
                    <label htmlFor="bulk-custom-type">Custom Functional Type</label>
                    <input
                      id="bulk-custom-type"
                      className="fl-input"
                      value={customType}
                      onChange={(e) => setCustomType(e.target.value)}
                      placeholder="e.g. Submeter Relay"
                    />
                  </div>
                )}

                <div className="fl-field">
                  <label htmlFor="bulk-subtype">Subtype (optional)</label>
                  <input
                    id="bulk-subtype"
                    className="fl-input"
                    value={compSubtype}
                    onChange={(e) => setCompSubtype(e.target.value)}
                    placeholder="e.g. 20A GFCI / 12k BTU"
                  />
                </div>

                {(compType === "range_oven" || compType === "dryer" || compType === "water_heater") && (
                  <div className="fl-field">
                    <label htmlFor="bulk-fuel">Fuel Type (Electric default)</label>
                    <select
                      id="bulk-fuel"
                      className="fl-select"
                      value={compFuelType}
                      onChange={(e) => setCompFuelType(e.target.value)}
                    >
                      <option value="electric">Electric (Default)</option>
                      <option value="induction">Induction</option>
                      <option value="gas">Gas</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </div>
                )}

                <div className="fl-field">
                  <label htmlFor="bulk-qty">Quantity</label>
                  <div className="fl-row">
                    <input
                      id="bulk-qty"
                      type="number"
                      min="0"
                      step="1"
                      className="fl-input"
                      style={{ width: 88 }}
                      disabled={compQtyUnknown}
                      value={compQtyStr}
                      onChange={(e) => setCompQtyStr(e.target.value)}
                    />
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={compQtyUnknown}
                        onChange={(e) => setCompQtyUnknown(e.target.checked)}
                      />
                      Unknown
                    </label>
                  </div>
                </div>
              </div>

              <button type="submit" className="fl-btn fl-btn--primary" disabled={unitRooms.length === 0}>
                + Add Component Group
              </button>
            </form>

            {/* Room Filter Pills */}
            <div className="fl-row">
              <button
                type="button"
                className={`fl-btn fl-btn--sm ${!selection.roomId ? "fl-btn--active" : ""}`}
                onClick={() => onSelectEntity({ roomId: null, groupId: null, instanceId: null })}
              >
                All Rooms ({unitGroups.length})
              </button>
              {unitRooms.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`fl-btn fl-btn--sm ${selection.roomId === r.id ? "fl-btn--active" : ""}`}
                  onClick={() => onSelectEntity({ roomId: r.id, groupId: null, instanceId: null })}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {unitRooms
              .filter((r) => !selection.roomId || r.id === selection.roomId)
              .map((room) => {
                const groups = unitGroups.filter((g) => g.roomId === room.id);
                return (
                  <div key={room.id} className="fl-panel">
                    <div className="fl-panel-title">
                      <span>// {room.label}</span>
                      <span>{groups.length} group{groups.length === 1 ? "" : "s"}</span>
                    </div>

                    {groups.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: "var(--fl-text-3)" }}>
                        No components recorded in this room yet (nothing assumed present until entered).
                      </div>
                    ) : (
                      groups.map((grp) => {
                        const cat = getCategoryMeta(grp.category);
                        const counts = computeGroupCounts(grp, dataset.componentInstances);
                        const tracked = unitInstances.filter((i) => i.groupId === grp.id);
                        const grpIssues = unitIssues.filter(
                          (i) => i.groupId === grp.id && i.status !== "resolved"
                        );
                        const isSel = selection.groupId === grp.id;
                        const showSlotGrid =
                          counts.totalQuantity !== null &&
                          counts.totalQuantity > 0 &&
                          counts.totalQuantity <= 48;
                        const untrackedSlots =
                          showSlotGrid && counts.untrackedCount !== null ? counts.untrackedCount : 0;

                        return (
                          <div
                            key={grp.id}
                            className="fl-group-item"
                            style={{
                              borderColor: isSel ? "var(--fl-accent)" : undefined,
                            }}
                          >
                            <div className="fl-row-between">
                              <div className="fl-row">
                                <span style={{ color: cat.tokenVar, display: "inline-flex" }}>
                                  <FixtureIcon category={grp.category} functionalType={grp.functionalType} />
                                </span>
                                <div>
                                  <strong style={{ color: "var(--fl-text-1)" }}>
                                    {formatFunctionalType(grp.functionalType)}
                                  </strong>
                                  {grp.subtype && (
                                    <span style={{ color: "var(--fl-text-3)", fontSize: 12 }}>
                                      {" "}
                                      • {grp.subtype}
                                    </span>
                                  )}
                                  <div className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                                    {cat.label}
                                    {grp.attributes.fuelType ? ` • fuel: ${String(grp.attributes.fuelType)}` : ""}
                                    {grp.attributes.mode ? ` • ${String(grp.attributes.mode)}` : ""}
                                  </div>
                                </div>
                              </div>

                              <EditButton kind="group" id={grp.id} label={formatFunctionalType(grp.functionalType)} onEdit={onEdit} />
                              {grpIssues.length > 0 && (
                                <span className="fl-pill fl-pill--danger">▲ {grpIssues.length} open</span>
                              )}
                            </div>

                            {/* Interactive SlotGrid (<=48 known items) */}
                            {showSlotGrid && (
                              <div>
                                <div
                                  className="fl-slots"
                                  role="group"
                                  aria-label={`${formatFunctionalType(grp.functionalType)} visual slot grid`}
                                >
                                  {tracked.map((inst) => {
                                    const iIssues = unitIssues.filter(
                                      (i) => i.instanceId === inst.id && i.status !== "resolved"
                                    ).length;
                                    const condVars = conditionTokenVars(inst.condition);
                                    const isInstSel = selection.instanceId === inst.id;
                                    const slotStyle = {
                                      "--slot-c": condVars.color,
                                      "--slot-soft": condVars.soft,
                                    } as CSSProperties;
                                    return (
                                      <button
                                        key={inst.id}
                                        type="button"
                                        className={[
                                          "fl-slot fl-slot--tracked",
                                          inst.condition === "out_of_service" ? "fl-slot--oos" : "",
                                          inst.condition === "unknown" ? "fl-slot--unknown" : "",
                                          isInstSel ? "fl-slot--selected" : "",
                                        ]
                                          .filter(Boolean)
                                          .join(" ")}
                                        style={slotStyle}
                                        title={`${inst.locationLabel} • ${CONDITION_LABELS[inst.condition]}${
                                          iIssues > 0 ? ` • ${iIssues} open issue(s)` : ""
                                        }`}
                                        onClick={() =>
                                          onSelectEntity({
                                            roomId: room.id,
                                            groupId: grp.id,
                                            instanceId: inst.id,
                                          })
                                        }
                                      >
                                        <FixtureIcon category={grp.category} functionalType={grp.functionalType} />
                                        <span className="fl-slot-cond" aria-hidden="true">
                                          {conditionGlyph(inst.condition)}
                                        </span>
                                        {iIssues > 0 && (
                                          <span className="fl-slot-issue" aria-label={`${iIssues} open issues`}>
                                            {iIssues}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}

                                  {Array.from({ length: untrackedSlots }).map((_, sIdx) => (
                                    <button
                                      key={`untracked-${grp.id}-${sIdx}`}
                                      type="button"
                                      className="fl-slot"
                                      title={`Untracked slot #${tracked.length + sIdx + 1} — click or press Enter to promote to individually tracked record`}
                                      aria-label={`Promote untracked ${formatFunctionalType(
                                        grp.functionalType
                                      )} slot ${tracked.length + sIdx + 1} to tracked instance`}
                                      onClick={() => {
                                        setPromoteGroupId(grp.id);
                                        setPromoteSlotIndex(tracked.length + sIdx + 1);
                                        setPromoteLoc("");
                                      }}
                                    >
                                      <span style={{ fontSize: 16, fontWeight: 600 }}>+</span>
                                    </button>
                                  ))}
                                </div>
                                <div className="fl-slots-legend" style={{ marginTop: 6 }}>
                                  <span>Solid = tracked ({counts.trackedCount})</span>
                                  <span>Dashed (+) = untracked ({untrackedSlots}, click to track)</span>
                                </div>
                              </div>
                            )}

                            {/* Inline Quantity + Condition Controls */}
                            <div className="fl-row-between">
                              <div className="fl-row">
                                <span style={{ fontSize: 12, color: "var(--fl-text-3)" }}>Qty:</span>
                                <button
                                  type="button"
                                  className="fl-btn fl-btn--sm"
                                  aria-label={`Decrease ${grp.functionalType} quantity`}
                                  onClick={() => {
                                    const next = counts.totalQuantity === null ? 0 : counts.totalQuantity - 1;
                                    const res = onUpdateGroupQty(grp.id, next);
                                    if (!res.ok) setFeedback({ tone: "danger", text: res.error! });
                                  }}
                                >
                                  −
                                </button>
                                <span
                                  className="fl-mono"
                                  style={{
                                    minWidth: 58,
                                    textAlign: "center",
                                    fontWeight: 700,
                                    color: "var(--fl-text-1)",
                                  }}
                                >
                                  {counts.totalQuantity === null ? "Unknown" : counts.totalQuantity}
                                </span>
                                <button
                                  type="button"
                                  className="fl-btn fl-btn--sm"
                                  aria-label={`Increase ${grp.functionalType} quantity`}
                                  onClick={() => {
                                    const next = counts.totalQuantity === null ? 1 : counts.totalQuantity + 1;
                                    const res = onUpdateGroupQty(grp.id, next);
                                    if (!res.ok) setFeedback({ tone: "danger", text: res.error! });
                                  }}
                                >
                                  +
                                </button>
                                <button
                                  type="button"
                                  className={`fl-btn fl-btn--sm ${counts.totalQuantity === null ? "fl-btn--active" : ""}`}
                                  onClick={() => {
                                    const res = onUpdateGroupQty(
                                      grp.id,
                                      counts.totalQuantity === null ? Math.max(1, counts.trackedCount) : null
                                    );
                                    if (!res.ok) setFeedback({ tone: "danger", text: res.error! });
                                  }}
                                >
                                  {counts.totalQuantity === null ? "Set Count" : "Unknown"}
                                </button>
                              </div>

                              <select
                                className="fl-select"
                                aria-label={`Condition for ${grp.functionalType}`}
                                value={grp.condition}
                                onChange={(e) => {
                                  const res = onUpdateGroupCondition(grp.id, e.target.value as ConditionState);
                                  if (!res.ok) setFeedback({ tone: "danger", text: res.error! });
                                }}
                              >
                                {(Object.keys(CONDITION_LABELS) as ConditionState[]).map((c) => (
                                  <option key={c} value={c}>
                                    Cond: {CONDITION_LABELS[c]}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="fl-row-between" style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
                              <span className="fl-mono">
                                Tracked: {counts.trackedCount} • Untracked:{" "}
                                {counts.untrackedCount === null ? "?" : counts.untrackedCount}
                              </span>
                              <div className="fl-row">
                                <button
                                  type="button"
                                  className="fl-btn fl-btn--sm"
                                  onClick={() => {
                                    setPromoteGroupId(promoteGroupId === grp.id ? null : grp.id);
                                    setPromoteSlotIndex(null);
                                    setPromoteLoc("");
                                  }}
                                >
                                  + Track Individual
                                </button>
                                <button
                                  type="button"
                                  className="fl-btn fl-btn--sm"
                                  onClick={() => {
                                    onSelectEntity({ roomId: room.id, groupId: grp.id, instanceId: null });
                                    onTabChange("issues");
                                  }}
                                >
                                  + Log Issue
                                </button>
                              </div>
                            </div>

                            {promoteGroupId === grp.id && (
                              <form
                                onSubmit={handlePromoteSubmit}
                                className="fl-instance-item"
                                style={{ borderColor: "var(--fl-accent)" }}
                              >
                                <strong style={{ fontSize: 12.5, color: "var(--fl-text-1)" }}>
                                  Promote Individual Tracked Instance
                                  {promoteSlotIndex ? ` (Slot #${promoteSlotIndex})` : ""}
                                </strong>
                                <input
                                  className="fl-input"
                                  autoFocus
                                  placeholder="Location label (e.g. Counter outlet beside sink)"
                                  value={promoteLoc}
                                  onChange={(e) => setPromoteLoc(e.target.value)}
                                />
                                <div className="fl-row">
                                  <select
                                    className="fl-select"
                                    value={promoteCond}
                                    onChange={(e) => setPromoteCond(e.target.value as ConditionState)}
                                  >
                                    {(Object.keys(CONDITION_LABELS) as ConditionState[]).map((c) => (
                                      <option key={c} value={c}>
                                        {CONDITION_LABELS[c]}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    className="fl-input"
                                    style={{ flex: 1 }}
                                    placeholder="Optional notes"
                                    value={promoteNotes}
                                    onChange={(e) => setPromoteNotes(e.target.value)}
                                  />
                                </div>
                                <div className="fl-row">
                                  <button type="submit" className="fl-btn fl-btn--primary fl-btn--sm">
                                    Create Tracked Record
                                  </button>
                                  <button
                                    type="button"
                                    className="fl-btn fl-btn--sm"
                                    onClick={() => {
                                      setPromoteGroupId(null);
                                      setPromoteSlotIndex(null);
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            )}

                            {/* Individually Tracked Instances List */}
                            {tracked.length > 0 && (
                              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                                {tracked.map((inst) => {
                                  const iIssues = unitIssues.filter(
                                    (i) => i.instanceId === inst.id && i.status !== "resolved"
                                  );
                                  const isInstSel = selection.instanceId === inst.id;
                                  return (
                                    <div
                                      key={inst.id}
                                      className="fl-instance-item"
                                      style={{
                                        borderColor: isInstSel ? "var(--fl-accent)" : undefined,
                                      }}
                                    >
                                      <div className="fl-row-between">
                                        <div>
                                          <strong style={{ fontSize: 13, color: "var(--fl-text-1)" }}>
                                            {conditionGlyph(inst.condition)} {inst.locationLabel}
                                          </strong>
                                          <div className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                                            {inst.id}
                                          </div>
                                        </div>
                                        <EditButton kind="instance" id={inst.id} label={inst.locationLabel} onEdit={onEdit} />
                                        {iIssues.length > 0 && (
                                          <span className="fl-pill fl-pill--danger">
                                            ▲ {iIssues.length} open
                                          </span>
                                        )}
                                      </div>

                                      <div className="fl-row-between">
                                        <select
                                          className="fl-select"
                                          aria-label={`Condition for ${inst.locationLabel}`}
                                          value={inst.condition}
                                          onChange={(e) =>
                                            onUpdateInstanceCondition(
                                              inst.id,
                                              e.target.value as ConditionState
                                            )
                                          }
                                        >
                                          {(Object.keys(CONDITION_LABELS) as ConditionState[]).map((c) => (
                                            <option key={c} value={c}>
                                              {CONDITION_LABELS[c]}
                                            </option>
                                          ))}
                                        </select>

                                        <div className="fl-row">
                                          <button
                                            type="button"
                                            className="fl-btn fl-btn--sm"
                                            onClick={() => {
                                              onSelectEntity({
                                                roomId: room.id,
                                                groupId: grp.id,
                                                instanceId: inst.id,
                                              });
                                              onTabChange("issues");
                                            }}
                                          >
                                            + Issue
                                          </button>
                                          {confirmArchiveId === inst.id ? (
                                            <>
                                              <button
                                                type="button"
                                                className="fl-btn fl-btn--danger fl-btn--sm"
                                                onClick={() => {
                                                  onArchiveInstance(inst.id);
                                                  setConfirmArchiveId(null);
                                                  setFeedback({
                                                    tone: "info",
                                                    text: `Archived "${inst.locationLabel}" (issues & history preserved).`,
                                                  });
                                                }}
                                              >
                                                Confirm Archive
                                              </button>
                                              <button
                                                type="button"
                                                className="fl-btn fl-btn--sm"
                                                onClick={() => setConfirmArchiveId(null)}
                                              >
                                                Cancel
                                              </button>
                                            </>
                                          ) : (
                                            <button
                                              type="button"
                                              className="fl-btn fl-btn--sm"
                                              onClick={() => setConfirmArchiveId(inst.id)}
                                            >
                                              Archive
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      {inst.notes && (
                                        <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
                                          {inst.notes}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
          </>
        )}

        {/* TAB 3: ISSUES & RESOLUTION HISTORY */}
        {activeTab === "issues" && (
          <>
            <form className="fl-panel" onSubmit={handleCreateIssueSubmit}>
              <div className="fl-panel-title">
                <span>// ATTACH NEW ISSUE</span>
                <span className="fl-mono">MULTIPLE ALLOWED</span>
              </div>

              <div className="fl-field-grid">
                <div className="fl-field">
                  <label htmlFor="issue-scope">Link Target</label>
                  <select
                    id="issue-scope"
                    className="fl-select"
                    value={issueTargetType}
                    onChange={(e) => {
                      const next = e.target.value as "unit" | "group" | "instance";
                      setIssueTargetType(next);
                      if (next === "instance") setIssueTargetId(unitInstances[0]?.id ?? "");
                      else if (next === "group") setIssueTargetId(unitGroups[0]?.id ?? "");
                      else setIssueTargetId("");
                    }}
                  >
                    <option value="instance" disabled={unitInstances.length === 0}>
                      Tracked Instance ({unitInstances.length})
                    </option>
                    <option value="group" disabled={unitGroups.length === 0}>
                      Component Group ({unitGroups.length})
                    </option>
                    <option value="unit">Unit-Wide</option>
                  </select>
                </div>

                <div className="fl-field">
                  <label htmlFor="issue-priority">Priority</label>
                  <select
                    id="issue-priority"
                    className="fl-select"
                    value={issuePriority}
                    onChange={(e) => setIssuePriority(e.target.value as IssuePriority)}
                  >
                    {(Object.keys(PRIORITY_LABELS) as IssuePriority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {issueTargetType !== "unit" && (
                <div className="fl-field">
                  <label htmlFor="issue-target-item">Specific Component</label>
                  <select
                    id="issue-target-item"
                    className="fl-select"
                    value={issueTargetId}
                    onChange={(e) => setIssueTargetId(e.target.value)}
                  >
                    {issueTargetType === "instance"
                      ? unitInstances.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.locationLabel}
                          </option>
                        ))
                      : unitGroups.map((g) => {
                          const r = unitRooms.find((rm) => rm.id === g.roomId);
                          return (
                            <option key={g.id} value={g.id}>
                              {r?.label ?? "Room"} → {formatFunctionalType(g.functionalType)}
                            </option>
                          );
                        })}
                  </select>
                </div>
              )}

              <div className="fl-field">
                <label htmlFor="issue-title">Problem Summary</label>
                <input
                  id="issue-title"
                  className="fl-input"
                  placeholder="Describe the observed fault…"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                />
              </div>

              <div className="fl-field">
                <label htmlFor="issue-desc">Diagnostic Details</label>
                <textarea
                  id="issue-desc"
                  className="fl-textarea"
                  placeholder="Observed symptoms, circuit notes, replacement parts needed…"
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                />
              </div>

              <button type="submit" className="fl-btn fl-btn--primary">
                + Record Issue
              </button>
            </form>

            <div className="fl-panel">
              <div className="fl-panel-title">
                <span>// ISSUE LEDGER ({unitIssues.length})</span>
                <span className="fl-mono">CONDITION INDEPENDENT</span>
              </div>

              {unitIssues.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--fl-text-3)" }}>
                  No issues logged for this unit.
                </div>
              ) : (
                unitIssues.map((iss) => {
                  const inst = iss.instanceId
                    ? dataset.componentInstances.find((i) => i.id === iss.instanceId)
                    : undefined;
                  const grp = iss.groupId
                    ? dataset.componentGroups.find((g) => g.id === iss.groupId)
                    : undefined;
                  return (
                    <div key={iss.id} className="fl-group-item">
                      <div className="fl-row-between">
                        <div className="fl-row">
                          <span
                            className={`fl-pill fl-pill--${
                              iss.priority === "critical" || iss.priority === "high"
                                ? "danger"
                                : iss.priority === "medium"
                                  ? "warn"
                                  : "neutral"
                            }`}
                          >
                            {PRIORITY_LABELS[iss.priority]}
                          </span>
                          <span
                            className={`fl-pill fl-pill--${
                              iss.status === "resolved"
                                ? "ok"
                                : iss.status === "in_progress"
                                  ? "info"
                                  : "warn"
                            }`}
                          >
                            {ISSUE_STATUS_LABELS[iss.status]}
                          </span>
                        </div>
                        <span className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                          {iss.observedAt.slice(0, 10)}
                        </span>
                      </div>

                      <EditButton kind="issue" id={iss.id} label={iss.title} onEdit={onEdit} />
                      <strong style={{ color: "var(--fl-text-1)" }}>{iss.title}</strong>
                      <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
                        Target:{" "}
                        {inst
                          ? `Tracked "${inst.locationLabel}"`
                          : grp
                            ? formatFunctionalType(grp.functionalType)
                            : "Unit-wide"}
                      </div>
                      {iss.description && (
                        <div style={{ fontSize: 12.5, color: "var(--fl-text-2)" }}>
                          {iss.description}
                        </div>
                      )}

                      {iss.status !== "resolved" ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <div className="fl-row">
                            {iss.status === "open" && (
                              <button
                                type="button"
                                className="fl-btn fl-btn--sm"
                                onClick={() => onUpdateIssueStatus(iss.id, "in_progress")}
                              >
                                Mark In Progress
                              </button>
                            )}
                            <button
                              type="button"
                              className="fl-btn fl-btn--primary fl-btn--sm"
                              onClick={() => {
                                setResolvingIssueId(resolvingIssueId === iss.id ? null : iss.id);
                                setResolutionDraft("");
                              }}
                            >
                              ✓ Resolve Issue
                            </button>
                          </div>

                          {resolvingIssueId === iss.id && (
                            <div className="fl-instance-item">
                              <input
                                className="fl-input"
                                placeholder="Resolution summary (e.g. Replaced 20A GFCI & tested)"
                                value={resolutionDraft}
                                onChange={(e) => setResolutionDraft(e.target.value)}
                              />
                              <div className="fl-row">
                                <button
                                  type="button"
                                  className="fl-btn fl-btn--primary fl-btn--sm"
                                  onClick={() => handleConfirmResolve(iss.id)}
                                >
                                  Confirm Resolution
                                </button>
                                <button
                                  type="button"
                                  className="fl-btn fl-btn--sm"
                                  onClick={() => setResolvingIssueId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="fl-alert fl-alert--ok">
                          <div>
                            <strong>Resolved {iss.resolvedAt?.slice(0, 10)}:</strong>{" "}
                            {iss.resolutionText}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* TAB 4: PROPORTIONAL OCCUPANCY TIMELINE + AUDIT TRAIL */}
        {activeTab === "occupancy" && (
          <>
            <div className="fl-panel">
              <div className="fl-panel-title">
                <span>// OCCUPANCY TIMELINE</span>
                <span className="fl-mono">NO RESIDENT IDENTITY</span>
              </div>
              <OccupancyTimelineBar summary={occSummary} />
            </div>

            <form className="fl-panel" onSubmit={handleRecordOccupancySubmit}>
              <div className="fl-panel-title">
                <span>
                  {correctingId ? "// RECORD AUDIT CORRECTION" : "// RECORD TRANSITION"}
                </span>
              </div>

              {correctingId && (
                <div className="fl-alert fl-alert--info">
                  <span>Superseding entry {correctingId} (original preserved in audit trail).</span>
                  <button
                    type="button"
                    className="fl-btn fl-btn--sm"
                    onClick={() => setCorrectingId(null)}
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="fl-field-grid">
                <div className="fl-field">
                  <label htmlFor="occ-status">New State</label>
                  <select
                    id="occ-status"
                    className="fl-select"
                    value={occStatus}
                    onChange={(e) => setOccStatus(e.target.value as OccupancyState)}
                  >
                    <option value="vacant">Vacant</option>
                    <option value="occupied">Occupied</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>

                <div className="fl-field">
                  <label htmlFor="occ-effective">Effective Timestamp</label>
                  <input
                    id="occ-effective"
                    type="datetime-local"
                    className="fl-input"
                    value={occEffective}
                    onChange={(e) => setOccEffective(e.target.value)}
                  />
                </div>
              </div>

              {correctingId && (
                <div className="fl-field">
                  <label htmlFor="occ-corr-reason">Correction Reason (required)</label>
                  <input
                    id="occ-corr-reason"
                    className="fl-input"
                    placeholder="Reason for effective-date or state correction"
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                  />
                </div>
              )}

              <div className="fl-field">
                <label htmlFor="occ-note">Optional Note</label>
                <input
                  id="occ-note"
                  className="fl-input"
                  placeholder="e.g. Keys returned / walkthrough cleared"
                  value={occNote}
                  onChange={(e) => setOccNote(e.target.value)}
                />
              </div>

              <button type="submit" className="fl-btn fl-btn--primary">
                {correctingId ? "Save Audit Correction" : "+ Record Transition"}
              </button>
            </form>

            <div className="fl-panel">
              <div className="fl-panel-title">
                <span>// FULL AUDIT TRAIL ({unitTransitions.length})</span>
              </div>
              {unitTransitions.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--fl-text-3)" }}>
                  No occupancy transitions recorded yet.
                </div>
              ) : (
                unitTransitions
                  .slice()
                  .sort((a, b) => Date.parse(b.effectiveAt) - Date.parse(a.effectiveAt))
                  .map((t) => {
                    const isSuperseded = occSummary.supersededIds.has(t.id);
                    return (
                      <div
                        key={t.id}
                        className={`fl-timeline-item ${
                          isSuperseded ? "fl-timeline-item--superseded" : ""
                        }`}
                      >
                        <div className="fl-row-between">
                          <div className="fl-row">
                            <span
                              className={`fl-pill fl-pill--${
                                t.status === "vacant"
                                  ? "vacant"
                                  : t.status === "occupied"
                                    ? "occupied"
                                    : "neutral"
                              }`}
                            >
                              {OCCUPANCY_LABELS[t.status]}
                            </span>
                            {isSuperseded && <span className="fl-pill fl-pill--neutral">Superseded</span>}
                            {!isSuperseded && Date.parse(t.effectiveAt) > Date.now() && (
                              <span className="fl-pill fl-pill--info">Scheduled</span>
                            )}
                            {t.supersedesId && <span className="fl-pill fl-pill--info">Correction</span>}
                          </div>
                          {!isSuperseded && (
                            <button
                              type="button"
                              className="fl-btn fl-btn--ghost fl-btn--sm"
                              onClick={() => {
                                setCorrectingId(t.id);
                                setOccStatus(t.status);
                                setOccEffective(localDateTime(t.effectiveAt));
                                setCorrectionReason("");
                                requestAnimationFrame(() => document.getElementById("occ-corr-reason")?.focus());
                                setOccNote(t.note ?? "");
                              }}
                            >
                              Edit transition
                            </button>
                          )}
                        </div>
                        <div className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-2)" }}>
                          Effective: {t.effectiveAt.replace("T", " ").slice(0, 16)} UTC • Logged:{" "}
                          {t.recordedAt.slice(0, 10)}
                        </div>
                        {t.correctionReason && (
                          <div style={{ fontSize: 12, color: "var(--fl-accent)" }}>
                            Audit reason: {t.correctionReason}
                          </div>
                        )}
                        {t.note && (
                          <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>{t.note}</div>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
});

// Created By: Jevante Boxley