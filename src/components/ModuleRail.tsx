import { MODULE_REGISTRY } from "../modules/registry";
import type {
  BuildingRecord,
  ModuleId,
  UnitDerivedMetrics,
  UnitRecord,
} from "../domain/types";

interface ModuleRailProps {
  activeModuleId: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  moduleBadges: Record<ModuleId, number>;
  pinnedUnits: UnitRecord[];
  buildingsById: Map<string, BuildingRecord>;
  metricsIndex: Map<string, UnitDerivedMetrics>;
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string) => void;
  onUnpinUnit: (unitId: string) => void;
  onResetSyntheticData: () => void;
  onExportCsv: () => void;
}

export function ModuleRail({
  activeModuleId,
  onSelectModule,
  moduleBadges,
  pinnedUnits,
  buildingsById,
  metricsIndex,
  selectedUnitId,
  onSelectUnit,
  onUnpinUnit,
  onResetSyntheticData,
  onExportCsv,
}: ModuleRailProps) {
  return (
    <aside className="fl-rail" aria-label="Module Registry and Pinned Units">
      <div>
        <div className="fl-rail-section-title">// MODULE REGISTRY</div>
        <nav className="fl-module-list" aria-label="FAULT//LINE Modules">
          {MODULE_REGISTRY.map((mod) => {
            const active = mod.id === activeModuleId;
            return (
              <button
                key={mod.id}
                type="button"
                className={`fl-module-btn ${active ? "fl-module-btn--active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onSelectModule(mod.id)}
                title={`${mod.title}: ${mod.description} (Alt+${mod.shortcut})`}
              >
                <span
                  className="fl-module-glyph"
                  style={{ color: mod.accentVar, borderColor: active ? mod.accentVar : undefined }}
                  aria-hidden="true"
                >
                  {mod.glyph}
                </span>
                <span className="fl-module-text">
                  <span className="fl-module-name">{mod.title}</span>
                  <span className="fl-module-sub">{mod.subtitle}</span>
                </span>
                <span className="fl-module-count">{moduleBadges[mod.id] ?? 0}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div>
        <div className="fl-rail-section-title">// PINNED UNITS ({pinnedUnits.length})</div>
        {pinnedUnits.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--fl-text-3)", padding: "4px 6px" }}>
            Pin frequently visited units from the inspector for instant jumps.
          </div>
        ) : (
          <div className="fl-pinned-list">
            {pinnedUnits.map((unit) => {
              const bldg = buildingsById.get(unit.buildingId);
              const metrics = metricsIndex.get(unit.id);
              const isSel = selectedUnitId === unit.id;
              return (
                <div
                  key={unit.id}
                  className="fl-pinned-item"
                  style={{
                    borderColor: isSel ? "var(--fl-accent)" : undefined,
                  }}
                >
                  <button
                    type="button"
                    className="fl-btn fl-btn--ghost fl-btn--sm"
                    style={{
                      flex: 1,
                      justifyContent: "flex-start",
                      padding: 0,
                      height: "auto",
                      textAlign: "left",
                    }}
                    onClick={() => onSelectUnit(unit.id)}
                  >
                    <span>
                      <strong className="fl-mono" style={{ color: "var(--fl-text-1)" }}>
                        {bldg?.code} • {unit.kind === "common_area" ? unit.label : `U-${unit.label}`}
                      </strong>
                      <div style={{ fontSize: 11, color: "var(--fl-text-3)" }}>
                        {metrics?.occupancy.currentStatus ?? "unknown"} •{" "}
                        {metrics?.unresolvedIssueCount ?? 0} open
                      </div>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="fl-btn fl-btn--ghost fl-btn--sm"
                    aria-label={`Unpin ${unit.label}`}
                    onClick={() => onUnpinUnit(unit.id)}
                    title="Unpin"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="fl-rail-section-title">// DATA VAULT</div>
        <button type="button" className="fl-btn fl-btn--sm" onClick={onExportCsv}>
          ↓ Export CSV (Stable IDs)
        </button>
        <button type="button" className="fl-btn fl-btn--sm" onClick={onResetSyntheticData}>
          ↺ Reset Demo Property
        </button>
      </div>
    </aside>
  );
}
