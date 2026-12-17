import type { RefObject } from "react";
import type {
  DatasetTier,
  DensityPreference,
  DesktopConnectionStatus,
  MotionPreference,
} from "../domain/types";
import { SearchIcon } from "./Icons";

interface TopCommandBarProps {
  searchRef: RefObject<HTMLInputElement>;
  query: string;
  onQueryChange: (q: string) => void;
  desktopStatus: DesktopConnectionStatus;
  datasetTier: DatasetTier;
  onDatasetTierChange: (tier: DatasetTier) => void;
  totalUnits: number;
  visibleUnits: number;
  reducedMotion: MotionPreference;
  onReducedMotionChange: (pref: MotionPreference) => void;
  density: DensityPreference;
  onDensityChange: (density: DensityPreference) => void;
  onSwapPanels: () => void;
  onResetLayout: () => void;
  onOpenNewUnit: () => void;
  onOpenHelp: () => void;
}

export function TopCommandBar({
  searchRef,
  query,
  onQueryChange,
  desktopStatus,
  datasetTier,
  onDatasetTierChange,
  totalUnits,
  visibleUnits,
  reducedMotion,
  onReducedMotionChange,
  density,
  onDensityChange,
  onSwapPanels,
  onResetLayout,
  onOpenNewUnit,
  onOpenHelp,
}: TopCommandBarProps) {
  const isOwnWorkspace = datasetTier === "empty";
  return (
    <header className="fl-topbar" role="banner">
      <div className="fl-brand">
        <div className="fl-wordmark">
          <span className="fl-wm">
            FAULT<span className="fl-wm-slash">//</span>LINE
          </span>
          <span className="fl-wm-studio">QCPUNKS</span>
        </div>
      </div>

      <div className="fl-search-wrap">
        <span className="fl-search-icon" aria-hidden="true">
          <SearchIcon />
        </span>
        <input
          ref={searchRef}
          type="search"
          className="fl-search-input"
          aria-label="Search units, rooms, components, issues, or status"
          placeholder="Search units, rooms, components, issues, status…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        <span className="fl-kbd-hint" aria-hidden="true">
          / · ⌘K
        </span>
      </div>

      <div className="fl-topbar-controls">
        <span
          className={
            desktopStatus.mode === "live_ipc" ? "fl-pill fl-pill--live" : "fl-pill fl-pill--neutral"
          }
          title={desktopStatus.message}
          role="status"
        >
          ● {desktopStatus.mode === "live_ipc" ? desktopStatus.message : "Browser preview"}
        </span>

        <span
          className="fl-pill fl-pill--mock"
          title={
            isOwnWorkspace ? "Your records, saved only on this computer" : "Fictional demo records"
          }
        >
          ◇ {isOwnWorkspace ? "LOCAL DATA" : "DEMO DATA"} ({visibleUnits}/{totalUnits})
        </span>

        <select
          className="fl-select"
          aria-label="Workspace"
          value={datasetTier}
          onChange={(e) => onDatasetTierChange(e.target.value as DatasetTier)}
        >
          <option value="sample_small">Demo property</option>
          <option value="scale_200">Demo: 200 units</option>
          <option value="scale_4000">Demo: 4,000 units</option>
          <option value="empty">My workspace</option>
        </select>

        <select
          className="fl-select"
          aria-label="Motion preference"
          value={reducedMotion}
          onChange={(e) => onReducedMotionChange(e.target.value as MotionPreference)}
        >
          <option value="system">Motion: System</option>
          <option value="full">Motion: Full</option>
          <option value="reduced">Motion: Reduced</option>
          <option value="off">Motion: Off</option>
        </select>

        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() => onDensityChange(density === "comfortable" ? "compact" : "comfortable")}
          title="Toggle Comfortable / Compact UI density"
        >
          {density === "compact" ? "Compact" : "Comfy"}
        </button>

        <button
          type="button"
          className="fl-btn fl-btn--primary"
          onClick={onOpenNewUnit}
          title="Create new unit or common area (N)"
        >
          + Unit
        </button>

        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={onSwapPanels}
          title="Flip Rail & Inspector sides (persisted)"
        >
          ⇄
        </button>

        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={onResetLayout}
          title="Reset workspace layout preferences"
        >
          Reset
        </button>

        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          ?
        </button>
      </div>
    </header>
  );
}
