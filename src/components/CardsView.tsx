import { EditButton } from "./EntryEditor";
import type { OpenEditor } from "../state/entryEditor";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  BuildingRecord,
  UnitDerivedMetrics,
  UnitRecord,
} from "../domain/types";
import { OCCUPANCY_LABELS, READINESS_LABELS } from "../domain/catalog";

interface CardsViewProps {
  onEdit: OpenEditor;
  units: UnitRecord[];
  buildingsById: Map<string, BuildingRecord>;
  metricsIndex: Map<string, UnitDerivedMetrics>;
  selectedUnitId: string | null;
  pinnedUnitIds: string[];
  onSelectUnit: (unitId: string) => void;
  onTogglePin: (unitId: string) => void;
}

const ROW_HEIGHT = 176;
const OVERSCAN = 3;

export function CardsView({
  units,
  onEdit,
  buildingsById,
  metricsIndex,
  selectedUnitId,
  pinnedUnitIds,
  onSelectUnit,
  onTogglePin,
}: CardsViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState({ width: 920, height: 640 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setViewport({ width: el.clientWidth || 920, height: el.clientHeight || 640 });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pinnedSet = useMemo(() => new Set(pinnedUnitIds), [pinnedUnitIds]);
  const cols = Math.max(1, Math.floor((viewport.width - 28) / 292));
  const totalRows = Math.ceil(units.length / cols);
  const startRow = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleRowCount = Math.ceil(viewport.height / ROW_HEIGHT) + OVERSCAN * 2;
  const endRow = Math.min(totalRows, startRow + visibleRowCount);

  if (units.length === 0) {
    return (
      <div className="fl-virtual-scroll">
        <div className="fl-panel">
          <strong>No matching units</strong>
          <span style={{ color: "var(--fl-text-3)" }}>
            Adjust your search or filters to see units and common areas.
          </span>
        </div>
      </div>
    );
  }

  const rows: number[] = [];
  for (let r = startRow; r < endRow; r += 1) rows.push(r);

  return (
    <div
      ref={containerRef}
      className="fl-virtual-scroll"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      role="region"
      aria-label={`Unit cards view (${units.length} matching)`}
    >
      <div style={{ height: totalRows * ROW_HEIGHT, position: "relative" }}>
        {rows.map((rowIdx) => {
          const rowUnits = units.slice(rowIdx * cols, rowIdx * cols + cols);
          return (
            <div
              key={rowIdx}
              style={{
                position: "absolute",
                top: rowIdx * ROW_HEIGHT,
                left: 0,
                right: 0,
                display: "grid",
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gap: 12,
              }}
            >
              {rowUnits.map((unit) => {
                const bldg = buildingsById.get(unit.buildingId);
                const m = metricsIndex.get(unit.id);
                const occ = m?.occupancy.currentStatus ?? "unknown";
                const isSelected = unit.id === selectedUnitId;
                const isPinned = pinnedSet.has(unit.id);
                return (
                  <div
                    key={unit.id}
                    role="button"
                    tabIndex={0}
                    className={`fl-unit-card ${isSelected ? "fl-unit-card--selected" : ""}`}
                    style={{ height: ROW_HEIGHT - 12 }}
                    onClick={() => onSelectUnit(unit.id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectUnit(unit.id);
                      }
                    }}
                  >
                    <div className="fl-row-between">
                      <div>
                        <div className="fl-mono" style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                          {bldg?.code ?? "BLDG"} • {unit.floor ? `FL ${unit.floor}` : "COMMON"}
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--fl-text-1)" }}>
                          {unit.kind === "common_area" ? unit.label : `Unit ${unit.label}`}
                        </div>
                      </div>
                      <EditButton kind="unit" id={unit.id} label={unit.label} onEdit={onEdit} />
                      <button
                        type="button"
                        className={`fl-btn fl-btn--sm ${isPinned ? "fl-btn--active" : "fl-btn--ghost"}`}
                        aria-label={isPinned ? `Unpin ${unit.label}` : `Pin ${unit.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(unit.id);
                        }}
                      >
                        {isPinned ? "★" : "☆"}
                      </button>
                    </div>

                    <div className="fl-row">
                      <span
                        className={`fl-pill fl-pill--${
                          occ === "vacant" ? "vacant" : occ === "occupied" ? "occupied" : "neutral"
                        }`}
                      >
                        {occ === "occupied" ? "● " : occ === "vacant" ? "○ " : "◌ "}
                        {OCCUPANCY_LABELS[occ]}
                        {occ === "vacant" && m?.occupancy.vacancyDays !== null
                          ? ` (${m?.occupancy.vacancyDays}d)`
                          : ""}
                      </span>
                      <span className="fl-pill fl-pill--neutral">
                        {READINESS_LABELS[unit.readiness]}
                      </span>
                      {m && m.unresolvedIssueCount > 0 ? (
                        <span className="fl-pill fl-pill--danger">
                          ▲ {m.unresolvedIssueCount} open
                        </span>
                      ) : (
                        <span className="fl-pill fl-pill--ok">✓ Clear</span>
                      )}
                    </div>

                    <div
                      className="fl-row-between"
                      style={{
                        marginTop: "auto",
                        paddingTop: 6,
                        borderTop: "1px solid var(--fl-line-1)",
                        fontSize: 12,
                        color: "var(--fl-text-2)",
                      }}
                    >
                      <span>
                        {unit.kind === "common_area"
                          ? "Common Area"
                          : `${unit.bedroomCount ?? "?"} bed • ${unit.bathroomCount ?? "?"} bath`}
                      </span>
                      <span className="fl-mono" style={{ color: "var(--fl-text-3)" }}>
                        {m?.roomCount ?? 0}R / {m?.groupCount ?? 0}G / {m?.trackedInstanceCount ?? 0}T
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
