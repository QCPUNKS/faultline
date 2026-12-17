import { EditButton } from "./EntryEditor";
import { getEditorEntry, type OpenEditor } from "../state/entryEditor";
import { useMemo } from "react";
import type {
  BuildingRecord,
  CanonicalDataset,
  IssuePriority,
  IssueStatus,
  ModuleId,
  UnitDerivedMetrics,
} from "../domain/types";
import {
  formatFunctionalType,
  getCategoryMeta,
  ISSUE_STATUS_LABELS,
  PRIORITY_LABELS,
  READINESS_LABELS,
} from "../domain/catalog";

const PRIORITY_RANK: Record<IssuePriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };

interface ModuleViewsProps {
  onEdit: OpenEditor;
  moduleId: ModuleId;
  dataset: CanonicalDataset;
  buildingsById: Map<string, BuildingRecord>;
  metricsIndex: Map<string, UnitDerivedMetrics>;
  query: string;
  onJumpToUnit: (unitId: string, opts?: { roomId?: string; groupId?: string; instanceId?: string; tab?: "overview" | "components" | "issues" | "occupancy" }) => void;
  onQuickIssueStatus: (issueId: string, status: IssueStatus, resolutionText?: string) => void;
}

export function ModuleViews({
  moduleId,
  dataset,
  onEdit,
  buildingsById,
  metricsIndex,
  query,
  onJumpToUnit,
  onQuickIssueStatus,
}: ModuleViewsProps) {
  const unitMap = useMemo(() => new Map(dataset.units.map((u) => [u.id, u])), [dataset.units]);
  const roomMap = useMemo(() => new Map(dataset.rooms.map((r) => [r.id, r])), [dataset.rooms]);
  const groupMap = useMemo(
    () => new Map(dataset.componentGroups.map((g) => [g.id, g])),
    [dataset.componentGroups]
  );
  const instanceMap = useMemo(
    () => new Map(dataset.componentInstances.map((i) => [i.id, i])),
    [dataset.componentInstances]
  );
  const q = query.trim().toLowerCase();

  if (moduleId === "repair") {
    const matchingIssues = dataset.issues
      .filter((i) => !i.archivedAt)
      .filter((i) => {
        if (!q) return true;
        const u = unitMap.get(i.unitId);
        return (
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.priority.includes(q) ||
          i.status.includes(q) ||
          (u?.label.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          Number(a.status === "resolved") - Number(b.status === "resolved") ||
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
      );
    const activeIssues = matchingIssues.slice(0, 120);

    return (
      <div className="fl-virtual-scroll" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="fl-row-between">
          <div>
            <strong className="fl-mono">RE:PAIR — Diagnostics & Issue Queue</strong>
            <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
              Cross-linked directly to canonical units, rooms, component groups, and tracked instances.
            </div>
          </div>
          <span className="fl-pill fl-pill--danger">
            {matchingIssues.filter((i) => i.status !== "resolved").length} unresolved
          </span>
        </div>

        {activeIssues.map((iss) => {
          const u = unitMap.get(iss.unitId);
          const b = u ? buildingsById.get(u.buildingId) : undefined;
          const r = iss.roomId ? roomMap.get(iss.roomId) : undefined;
          const g = iss.groupId ? groupMap.get(iss.groupId) : undefined;
          const inst = iss.instanceId ? instanceMap.get(iss.instanceId) : undefined;
          return (
            <div key={iss.id} className="fl-panel">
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
                  <strong>{iss.title}</strong>
                  <EditButton kind="issue" id={iss.id} label={iss.title} onEdit={onEdit} />
                </div>
                <div className="fl-row">
                  <button
                    type="button"
                    className="fl-btn fl-btn--sm"
                    onClick={() =>
                      onJumpToUnit(iss.unitId, {
                        roomId: iss.roomId,
                        groupId: iss.groupId,
                        instanceId: iss.instanceId,
                        tab: "issues",
                      })
                    }
                  >
                    Inspect Unit {u?.label ?? "?"}
                  </button>
                  {iss.status === "open" && (
                    <button
                      type="button"
                      className="fl-btn fl-btn--sm"
                      onClick={() => onQuickIssueStatus(iss.id, "in_progress")}
                    >
                      Start Work
                    </button>
                  )}
                </div>
              </div>
              <div style={{ fontSize: 12, color: "var(--fl-text-2)" }}>
                {b?.code} • {u?.kind === "common_area" ? u.label : `Unit ${u?.label}`}
                {r ? ` → ${r.label}` : ""}
                {g ? ` → ${formatFunctionalType(g.functionalType)}` : ""}
                {inst ? ` → "${inst.locationLabel}"` : ""}
              </div>
              {iss.description && (
                <div style={{ fontSize: 12.5, color: "var(--fl-text-3)" }}>{iss.description}</div>
              )}
              {iss.resolutionText && (
                <div className="fl-alert fl-alert--ok">
                  <span>
                    <strong>Resolution:</strong> {iss.resolutionText}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (moduleId === "rebuild") {
    const turnoverUnits = dataset.units
      .filter((u) => !u.archivedAt)
      .filter((u) => {
        const m = metricsIndex.get(u.id);
        const isVacantOrTurnover =
          m?.occupancy.currentStatus === "vacant" ||
          u.readiness === "turnover" ||
          u.readiness === "not_ready";
        if (!isVacantOrTurnover) return false;
        if (!q) return true;
        return u.label.toLowerCase().includes(q) || u.notes.toLowerCase().includes(q);
      })
      .slice(0, 120);

    return (
      <div className="fl-virtual-scroll" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="fl-row-between">
          <div>
            <strong className="fl-mono">RE:BUILD — Unit Turnovers & Vacancy Pipeline</strong>
            <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
              Occupancy state and maintenance readiness are tracked independently.
            </div>
          </div>
          <span className="fl-pill fl-pill--warn">{turnoverUnits.length} active turnovers/vacant</span>
        </div>

        {turnoverUnits.map((u) => {
          const b = buildingsById.get(u.buildingId);
          const m = metricsIndex.get(u.id);
          return (
            <div key={u.id} className="fl-panel">
              <div className="fl-row-between">
                <div>
                  <strong>
                    {b?.code} • Unit {u.label}
                  </strong>{" "}
                  <span className="fl-mono" style={{ fontSize: 11.5, color: "var(--fl-text-3)" }}>
                    ({u.bedroomCount ?? "?"}bd / {u.bathroomCount ?? "?"}ba)
                  </span>
                </div>
                <div className="fl-row">
                  <span className="fl-pill fl-pill--warn">
                    {m?.occupancy.currentStatus ?? "unknown"}
                    {m?.occupancy.vacancyDays !== null ? ` • ${m?.occupancy.vacancyDays}d vacant` : ""}
                  </span>
                  <EditButton kind="unit" id={u.id} label={u.label} onEdit={onEdit} />
                  <span className="fl-pill fl-pill--info">{READINESS_LABELS[u.readiness]}</span>
                  <button
                    type="button"
                    className="fl-btn fl-btn--sm fl-btn--primary"
                    onClick={() => onJumpToUnit(u.id, { tab: "occupancy" })}
                  >
                    Open Timeline
                  </button>
                </div>
              </div>
              {u.notes && <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>{u.notes}</div>}
            </div>
          );
        })}
      </div>
    );
  }

  if (moduleId === "restock") {
    const rollup = new Map<
      string,
      { category: string; functionalType: string; totalKnown: number; unknownGroups: number; faultyGroups: number; groups: typeof dataset.componentGroups }
    >();
    for (const g of dataset.componentGroups) {
      if (g.archivedAt) continue;
      const key = `${g.category}::${g.functionalType}`;
      let row = rollup.get(key);
      if (!row) {
        row = {
          category: g.category,
          functionalType: g.functionalType,
          totalKnown: 0,
          unknownGroups: 0,
          faultyGroups: 0,
          groups: [],
        };
        rollup.set(key, row);
      }
      row.groups.push(g);
      if (g.totalQuantity === null) row.unknownGroups += 1;
      else row.totalKnown += g.totalQuantity;
      if (g.condition === "faulty" || g.condition === "out_of_service") row.faultyGroups += 1;
    }
    const items = Array.from(rollup.values())
      .filter((r) => !q || r.functionalType.toLowerCase().includes(q) || r.category.toLowerCase().includes(q))
      .sort((a, b) => b.faultyGroups - a.faultyGroups || b.totalKnown - a.totalKnown);

    return (
      <div className="fl-virtual-scroll" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div>
          <strong className="fl-mono">RE:STOCK — Property-Wide Component Demand Rollup</strong>
          <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
            Derived directly from canonical component groups (unknown quantities never coerced to zero). Stock ledger commands will wire here after the initial unit vertical slice.
          </div>
        </div>
        <div className="fl-panel">
          {items.map((item) => {
            const cat = getCategoryMeta(item.category);
            return (
              <div
                key={`${item.category}-${item.functionalType}`}
                className="fl-row-between"
                style={{
                  padding: "6px 0",
                  borderBottom: "1px solid var(--fl-line-1)",
                }}
              >
                <div className="fl-row">
                  <span style={{ color: cat.tokenVar }}>{cat.glyph}</span>
                  <strong>{formatFunctionalType(item.functionalType)}</strong>
                  <span className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                    {cat.label}
                  </span>
                </div>
                <div className="fl-row">
                  <span className="fl-pill fl-pill--info">Known Qty: {item.totalKnown}</span>
                  {item.unknownGroups > 0 && (
                    <span className="fl-pill fl-pill--neutral">
                      +{item.unknownGroups} unknown grp
                    </span>
                  )}
                  {item.faultyGroups > 0 && (
                    <span className="fl-pill fl-pill--danger">{item.faultyGroups} faulty</span>
                  )}
                  <details>
                    <summary className="fl-btn fl-btn--sm">Edit groups</summary>
                    {item.groups.map(group => <div className="fl-row-between" key={group.id}>
                      <span>{buildingsById.get(unitMap.get(group.unitId)?.buildingId ?? "")?.code} · {unitMap.get(group.unitId)?.label} · {roomMap.get(group.roomId)?.label}</span>
                      <EditButton kind="group" id={group.id} label={formatFunctionalType(group.functionalType)} onEdit={onEdit} />
                    </div>)}
                  </details>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // RE:CALL — Automatic chronological progress journal
  return (
    <div className="fl-virtual-scroll" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div>
        <strong className="fl-mono">RE:CALL — Automatic Progress & Context Journal</strong>
        <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
          Tracks every unit edit, fixture update, occupancy transition, and issue resolution in chronological detail so you never lose your place.
        </div>
      </div>
      <div className="fl-panel">
        {dataset.recallLog.length === 0 ? (
          <div style={{ color: "var(--fl-text-3)" }}>No logged actions yet.</div>
        ) : (
          dataset.recallLog.map((entry) => (
            <div key={entry.id} className="fl-timeline-item">
              <div className="fl-row-between">
                <div className="fl-row">
                  <span className="fl-pill fl-pill--info fl-mono">{entry.moduleId.toUpperCase()}</span>
                  <span className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                    {entry.timestamp.replace("T", " ").slice(0, 19)} UTC
                  </span>
                </div>
                {entry.entityId && entry.entityType && entry.entityType !== "occupancy" &&
                  getEditorEntry(dataset, entry.entityType, entry.entityId) &&
                  <EditButton kind={entry.entityType} id={entry.entityId} label={entry.entityType} onEdit={onEdit} />}
                {entry.entityType === "unit" && entry.entityId && (
                  <button
                    type="button"
                    className="fl-btn fl-btn--sm"
                    onClick={() => onJumpToUnit(entry.entityId!)}
                  >
                    Jump to Unit
                  </button>
                )}
              </div>
              <div style={{ fontSize: 13 }}>{entry.summary}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
