import { useMemo, useState } from "react";
import type { OccupancyState, OccupancySummary } from "../domain/types";
import { OCCUPANCY_LABELS } from "../domain/catalog";

type RangeWindow = "90d" | "1y" | "all";

interface OccupancyTimelineBarProps {
  summary: OccupancySummary;
  compact?: boolean;
  nowIso?: string;
}

interface TimelineSegment {
  id: string;
  status: OccupancyState;
  startMs: number;
  endMs: number;
  leftPct: number;
  widthPct: number;
  days: number;
  note?: string;
}

export function OccupancyTimelineBar({
  summary,
  compact = false,
  nowIso,
}: OccupancyTimelineBarProps) {
  const [range, setRange] = useState<RangeWindow>("1y");
  const nowMs = useMemo(() => (nowIso ? Date.parse(nowIso) : Date.now()), [nowIso]);

  const { segments, windowStartIso, windowEndIso } = useMemo(() => {
    const timeline = summary.effectiveTimeline;
    const dayMs = 24 * 60 * 60 * 1000;
    let startMs = nowMs - 365 * dayMs;
    if (range === "90d") startMs = nowMs - 90 * dayMs;
    else if (range === "all" && timeline.length > 0) {
      startMs = Math.min(Date.parse(timeline[0].effectiveAt), nowMs - 30 * dayMs);
    }

    const totalSpan = Math.max(dayMs, nowMs - startMs);
    const out: TimelineSegment[] = [];

    if (timeline.length === 0) {
      out.push({
        id: "seg-unknown-all",
        status: "unknown",
        startMs,
        endMs: nowMs,
        leftPct: 0,
        widthPct: 100,
        days: Math.round(totalSpan / dayMs),
        note: "No occupancy transitions recorded yet",
      });
    } else {
      // Leading unknown segment if timeline starts after windowStart
      const firstEff = Date.parse(timeline[0].effectiveAt);
      if (firstEff > startMs) {
        const clampedEnd = Math.min(firstEff, nowMs);
        out.push({
          id: "seg-leading-unknown",
          status: "unknown",
          startMs,
          endMs: clampedEnd,
          leftPct: 0,
          widthPct: Math.max(1, ((clampedEnd - startMs) / totalSpan) * 100),
          days: Math.max(0, Math.round((clampedEnd - startMs) / dayMs)),
          note: "Prior to first recorded transition",
        });
      }

      for (let i = 0; i < timeline.length; i += 1) {
        const cur = timeline[i];
        const segStart = Date.parse(cur.effectiveAt);
        const segEnd = i + 1 < timeline.length ? Date.parse(timeline[i + 1].effectiveAt) : nowMs;
        if (segEnd <= startMs || segStart >= nowMs) continue;
        const clampedStart = Math.max(startMs, segStart);
        const clampedEnd = Math.min(nowMs, segEnd);
        const leftPct = ((clampedStart - startMs) / totalSpan) * 100;
        const widthPct = Math.max(1.5, ((clampedEnd - clampedStart) / totalSpan) * 100);
        out.push({
          id: cur.id,
          status: cur.status,
          startMs: clampedStart,
          endMs: clampedEnd,
          leftPct,
          widthPct,
          days: Math.max(1, Math.round((clampedEnd - clampedStart) / dayMs)),
          note: cur.note,
        });
      }
    }

    return {
      segments: out,
      windowStartIso: new Date(startMs).toISOString().slice(0, 10),
      windowEndIso: new Date(nowMs).toISOString().slice(0, 10),
    };
  }, [summary.effectiveTimeline, range, nowMs]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="fl-row-between">
        <div className="fl-row" style={{ fontSize: 12, color: "var(--fl-text-3)" }}>
          <strong style={{ color: "var(--fl-text-1)" }}>
            {OCCUPANCY_LABELS[summary.currentStatus]}
          </strong>
          {summary.vacancyDays !== null && (
            <span className="fl-pill fl-pill--vacant fl-mono">
              Vacant {summary.vacancyDays}d
            </span>
          )}
          {summary.lastTransition && (
            <span className="fl-mono">since {summary.lastTransition.effectiveAt.slice(0, 10)}</span>
          )}
        </div>
        {!compact && (
          <div className="fl-segmented" role="group" aria-label="Occupancy timeline window">
            {(["90d", "1y", "all"] as RangeWindow[]).map((r) => (
              <button
                key={r}
                type="button"
                className={`fl-seg-btn ${range === r ? "fl-seg-btn--active" : ""}`}
                style={{ height: 22, padding: "0 7px", fontSize: 11 }}
                onClick={() => setRange(r)}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="fl-otl-bar" role="img" aria-label={`Occupancy timeline: currently ${summary.currentStatus}`}>
        {segments.map((seg) => (
          <div
            key={seg.id}
            className={`fl-otl-seg fl-otl-seg--${seg.status}`}
            style={{
              left: `${seg.leftPct}%`,
              width: `${seg.widthPct}%`,
            }}
            title={`${OCCUPANCY_LABELS[seg.status]} • ${new Date(seg.startMs)
              .toISOString()
              .slice(0, 10)} → ${new Date(seg.endMs).toISOString().slice(0, 10)} (${seg.days}d)${
              seg.note ? ` — ${seg.note}` : ""
            }`}
          />
        ))}
        <span className="fl-otl-today" title={`Today (${windowEndIso})`} />
      </div>

      <div className="fl-otl-axis">
        <span>{windowStartIso}</span>
        <span>
          <span style={{ color: "var(--fl-occ-occupied)" }}>■</span> Occupied ·{" "}
          <span style={{ color: "var(--fl-occ-vacant)" }}>▨</span> Vacant ·{" "}
          <span style={{ color: "var(--fl-occ-unknown)" }}>◌</span> Unknown
        </span>
        <span>Today</span>
      </div>
    </div>
  );
}
