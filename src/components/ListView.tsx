import { EditButton } from "./EntryEditor";
import type { OpenEditor } from "../state/entryEditor";
import { useEffect, useRef, useState } from "react";
import type {
  BuildingRecord,
  UnitDerivedMetrics,
  UnitRecord,
} from "../domain/types";
import { OCCUPANCY_LABELS, READINESS_LABELS } from "../domain/catalog";

interface ListViewProps {
  onEdit: OpenEditor;
  units: UnitRecord[];
  buildingsById: Map<string, BuildingRecord>;
  metricsIndex: Map<string, UnitDerivedMetrics>;
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string) => void;
}

const ROW_HEIGHT = 42;
const OVERSCAN = 6;

export function ListView({
  units,
  onEdit,
  buildingsById,
  metricsIndex,
  selectedUnitId,
  onSelectUnit,
}: ListViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setHeight(el.clientHeight || 600);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(height / ROW_HEIGHT) + OVERSCAN * 2;
  const endIdx = Math.min(units.length, startIdx + visibleCount);
  const slice = units.slice(startIdx, endIdx);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="fl-list-header" role="row">
        <span>Building</span>
        <span>Unit / Area</span>
        <span>Layout</span>
        <span>Occupancy</span>
        <span>Readiness</span>
        <span>Rooms/Grp</span>
        <span>Issues</span>
        <span>Notes / Alert</span>
      </div>
      <div
        ref={containerRef}
        style={{ flex: 1, overflowY: "auto", position: "relative" }}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        role="list"
        aria-label={`Compact unit list (${units.length} units, ${slice.length} mounted in DOM)`}
      >
        {units.length === 0 ? (
          <div style={{ padding: 16, color: "var(--fl-text-3)" }}>
            No matching units for active search and filters.
          </div>
        ) : (
          <div style={{ height: units.length * ROW_HEIGHT, position: "relative" }}>
            {slice.map((unit, idx) => {
              const absoluteIdx = startIdx + idx;
              const bldg = buildingsById.get(unit.buildingId);
              const m = metricsIndex.get(unit.id);
              const occ = m?.occupancy.currentStatus ?? "unknown";
              const isSelected = unit.id === selectedUnitId;
              return (
                <div key={unit.id} role="listitem" className="fl-list-entry" style={{ top: absoluteIdx * ROW_HEIGHT }}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  className={`fl-list-row ${isSelected ? "fl-list-row--selected" : ""}`}
                  onClick={() => onSelectUnit(unit.id)}
                >
                  <span className="fl-mono" style={{ color: "var(--fl-text-3)", fontSize: 12 }}>
                    {bldg?.code ?? "—"}
                  </span>
                  <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {unit.kind === "common_area" ? unit.label : `Unit ${unit.label}`}
                  </span>
                  <span className="fl-mono" style={{ fontSize: 12 }}>
                    {unit.kind === "common_area"
                      ? "Common"
                      : `${unit.bedroomCount ?? "?"}b/${unit.bathroomCount ?? "?"}ba`}
                  </span>
                  <span>
                    <span
                      className={`fl-pill fl-pill--${
                        occ === "vacant" ? "vacant" : occ === "occupied" ? "occupied" : "neutral"
                      }`}
                    >
                      {occ === "occupied" ? "● " : occ === "vacant" ? "○ " : "◌ "}
                      {OCCUPANCY_LABELS[occ]}
                    </span>
                  </span>
                  <span style={{ fontSize: 12.5, color: "var(--fl-text-2)" }}>
                    {READINESS_LABELS[unit.readiness]}
                  </span>
                  <span className="fl-mono" style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
                    {m?.roomCount ?? 0}R / {m?.groupCount ?? 0}G
                  </span>
                  <span>
                    {m && m.unresolvedIssueCount > 0 ? (
                      <span className="fl-pill fl-pill--danger">
                        ▲ {m.unresolvedIssueCount} open
                      </span>
                    ) : (
                      <span className="fl-pill fl-pill--ok">✓ 0</span>
                    )}
                  </span>
                  <span
                    style={{
                      color: m?.discrepancy.hasDiscrepancy ? "var(--fl-warn)" : "var(--fl-text-3)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontSize: 12.5,
                    }}
                  >
                    {m?.discrepancy.hasDiscrepancy
                      ? `⚠ ${m.discrepancy.messages[0]}`
                      : unit.notes || "—"}
                  </span>
                </button>
                <EditButton kind="unit" id={unit.id} label={unit.label} onEdit={onEdit} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
