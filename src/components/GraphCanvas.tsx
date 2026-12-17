import { EditButton } from "./EntryEditor";
import type { OpenEditor } from "../state/entryEditor";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type {
  CanonicalDataset,
  EntitySelection,
  GraphViewport,
  UnitDerivedMetrics,
  UnitRecord,
} from "../domain/types";
import {
  CONDITION_LABELS,
  formatFunctionalType,
  getCategoryMeta,
  OCCUPANCY_LABELS,
} from "../domain/catalog";
import { computeGroupCounts } from "../domain/invariants";
import { EntitySvgIcon } from "./Icons";

interface GraphNode {
  id: string;
  parentId: string | null;
  kind: "property" | "building" | "unit" | "common_area" | "room" | "group" | "instance" | "overflow";
  category?: string;
  title: string;
  subtitle: string;
  hue: string;
  soft: string;
  deep: string;
  x: number;
  y: number;
  level: number;
  expandable: boolean;
  expanded: boolean;
  openIssues: number;
  badges: Array<{ label: string; tone: "danger" | "warn" | "ok" | "info" | "vacant" | "occupied" | "neutral" }>;
  detailLine?: string;
  selectionPatch: Partial<EntitySelection>;
  hasInPort: boolean;
  hasOutPort: boolean;
}

interface GraphEdge {
  id: string;
  fromId: string;
  toId: string;
  color: string;
  hot: boolean;
  alert?: boolean;
}

interface GraphCanvasProps {
  onEdit: OpenEditor;
  dataset: CanonicalDataset;
  filteredUnits: UnitRecord[];
  metricsIndex: Map<string, UnitDerivedMetrics>;
  selection: EntitySelection;
  expandedNodeIds: string[];
  viewport: GraphViewport;
  nodePositions: Record<string, { x: number; y: number }>;
  unitPageSize: number;
  onViewportChange: (vp: GraphViewport) => void;
  onToggleExpand: (nodeId: string) => void;
  onSelectEntity: (patch: Partial<EntitySelection>) => void;
  onMoveNode: (nodeId: string, pos: { x: number; y: number }) => void;
  onResetNodePositions: () => void;
  onIncreaseUnitPage: () => void;
  onSwitchToList: () => void;
  onCreateFirstProperty?: () => void;
}

const COL_X = {
  property: 20,
  building: 274,
  unit: 528,
  room: 782,
  group: 1036,
  instance: 1290,
};

export function GraphCanvas({
  onEdit,
  dataset,
  filteredUnits,
  metricsIndex,
  selection,
  expandedNodeIds,
  viewport,
  nodePositions,
  unitPageSize,
  onViewportChange,
  onToggleExpand,
  onSelectEntity,
  onMoveNode,
  onResetNodePositions,
  onIncreaseUnitPage,
  onSwitchToList,
  onCreateFirstProperty,
}: GraphCanvasProps) {
  const expandedSet = useMemo(() => new Set(expandedNodeIds), [expandedNodeIds]);
  const [isPanning, setIsPanning] = useState(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const autoFramedRef = useRef(false);
  const panOrigin = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragNodeRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // Active ancestry path set (root -> selected) for 2.5px hot edges
  const ancestrySet = useMemo(() => {
    const set = new Set<string>();
    if (selection.propertyId) set.add(selection.propertyId);
    if (selection.buildingId) set.add(selection.buildingId);
    if (selection.unitId) set.add(selection.unitId);
    if (selection.roomId) set.add(selection.roomId);
    if (selection.groupId) set.add(selection.groupId);
    if (selection.instanceId) set.add(selection.instanceId);
    return set;
  }, [selection]);

  const { nodes, edges } = useMemo(() => {
    const outNodes: GraphNode[] = [];
    const outEdges: GraphEdge[] = [];
    const filteredUnitIds = new Set(filteredUnits.map((u) => u.id));
    const filteredUnitsByBuilding = new Map<string, UnitRecord[]>();
    for (const u of filteredUnits) {
      let arr = filteredUnitsByBuilding.get(u.buildingId);
      if (!arr) {
        arr = [];
        filteredUnitsByBuilding.set(u.buildingId, arr);
      }
      arr.push(u);
    }

    let cursorY = 28;

    for (const prop of dataset.properties) {
      if (prop.archivedAt) continue;
      const propBuildings = dataset.buildings.filter((b) => b.propertyId === prop.id && !b.archivedAt);
      const propExpanded = expandedSet.has(prop.id);
      const propStartY = cursorY;
      let totalOpen = 0;
      for (const u of filteredUnits) {
        totalOpen += metricsIndex.get(u.id)?.unresolvedIssueCount ?? 0;
      }

      if (propExpanded) {
        for (const bldg of propBuildings) {
          const bUnitsAll = filteredUnitsByBuilding.get(bldg.id) ?? [];
          const bExpanded = expandedSet.has(bldg.id);
          const bStartY = cursorY;

          if (bExpanded && bUnitsAll.length > 0) {
            let bounded = bUnitsAll.slice(0, unitPageSize);
            if (
              selection.unitId &&
              bUnitsAll.some((u) => u.id === selection.unitId) &&
              !bounded.some((u) => u.id === selection.unitId)
            ) {
              const selUnit = bUnitsAll.find((u) => u.id === selection.unitId)!;
              bounded = [selUnit, ...bounded.slice(0, Math.max(1, unitPageSize - 1))];
            }

            for (const unit of bounded) {
              if (!filteredUnitIds.has(unit.id)) continue;
              const uMetrics = metricsIndex.get(unit.id);
              const uExpanded = expandedSet.has(unit.id);
              const uRooms = dataset.rooms.filter((r) => r.unitId === unit.id && !r.archivedAt);
              const uStartY = cursorY;

              if (uExpanded && uRooms.length > 0) {
                for (const room of uRooms) {
                  const rExpanded = expandedSet.has(room.id);
                  const rGroups = dataset.componentGroups.filter(
                    (g) => g.roomId === room.id && !g.archivedAt
                  );
                  const rStartY = cursorY;

                  if (rExpanded && rGroups.length > 0) {
                    for (const grp of rGroups) {
                      const gExpanded = expandedSet.has(grp.id);
                      const gInstances = dataset.componentInstances.filter(
                        (inst) => inst.groupId === grp.id && !inst.archivedAt
                      );
                      const gStartY = cursorY;
                      const catMeta = getCategoryMeta(grp.category);
                      const counts = computeGroupCounts(grp, dataset.componentInstances);
                      const gOpenIssues = dataset.issues.filter(
                        (iss) => !iss.archivedAt && iss.status !== "resolved" && iss.groupId === grp.id
                      ).length;

                      if (gExpanded && gInstances.length > 0) {
                        for (const inst of gInstances) {
                          const iOpenIssues = dataset.issues.filter(
                            (iss) =>
                              !iss.archivedAt && iss.status !== "resolved" && iss.instanceId === inst.id
                          ).length;
                          const pos = nodePositions[inst.id] ?? { x: COL_X.instance, y: cursorY };
                          const instHue =
                            iOpenIssues > 0 || inst.condition === "faulty"
                              ? "var(--fl-danger)"
                              : catMeta.tokenVar;
                          outNodes.push({
                            id: inst.id,
                            parentId: grp.id,
                            kind: "instance",
                            category: grp.category,
                            title: inst.locationLabel,
                            subtitle: `Tracked • ${CONDITION_LABELS[inst.condition]}`,
                            hue: instHue,
                            soft: iOpenIssues > 0 ? "var(--fl-danger-soft)" : catMeta.softVar,
                            deep: catMeta.deepVar,
                            x: pos.x,
                            y: pos.y,
                            level: 6,
                            expandable: false,
                            expanded: false,
                            openIssues: iOpenIssues,
                            badges: [
                              {
                                label: CONDITION_LABELS[inst.condition],
                                tone:
                                  inst.condition === "faulty" || inst.condition === "out_of_service"
                                    ? "danger"
                                    : inst.condition === "needs_attention"
                                      ? "warn"
                                      : inst.condition === "good"
                                        ? "ok"
                                        : "neutral",
                              },
                              ...(iOpenIssues > 0
                                ? [{ label: `▲ ${iOpenIssues} issue`, tone: "danger" as const }]
                                : []),
                            ],
                            detailLine: inst.notes || "Individually tracked fixture",
                            selectionPatch: {
                              propertyId: prop.id,
                              buildingId: bldg.id,
                              unitId: unit.id,
                              roomId: room.id,
                              groupId: grp.id,
                              instanceId: inst.id,
                            },
                            hasInPort: true,
                            hasOutPort: false,
                          });
                          outEdges.push({
                            id: `edge-${grp.id}-${inst.id}`,
                            fromId: grp.id,
                            toId: inst.id,
                            color: iOpenIssues > 0 ? "var(--fl-danger)" : catMeta.tokenVar,
                            hot: ancestrySet.has(grp.id) && ancestrySet.has(inst.id),
                            alert: iOpenIssues > 0,
                          });
                          cursorY += 156;
                        }
                      } else {
                        cursorY += 152;
                      }

                      const gPos = nodePositions[grp.id] ?? {
                        x: COL_X.group,
                        y: (gStartY + Math.max(gStartY, cursorY - 152)) / 2,
                      };
                      outNodes.push({
                        id: grp.id,
                        parentId: room.id,
                        kind: "group",
                        category: grp.category,
                        title: formatFunctionalType(grp.functionalType),
                        subtitle: `${catMeta.label} • Qty ${
                          counts.totalQuantity === null ? "Unknown" : counts.totalQuantity
                        }`,
                        hue: catMeta.tokenVar,
                        soft: catMeta.softVar,
                        deep: catMeta.deepVar,
                        x: gPos.x,
                        y: gPos.y,
                        level: 5,
                        expandable: gInstances.length > 0,
                        expanded: gExpanded,
                        openIssues: gOpenIssues,
                        badges: [
                          {
                            label:
                              counts.totalQuantity === null
                                ? "Qty: ?"
                                : `Qty ${counts.totalQuantity} (${counts.trackedCount} tracked)`,
                            tone: counts.totalQuantity === null ? "neutral" : "info",
                          },
                          ...(gOpenIssues > 0
                            ? [{ label: `▲ ${gOpenIssues} open`, tone: "danger" as const }]
                            : []),
                        ],
                        detailLine: grp.subtype || CONDITION_LABELS[grp.condition],
                        selectionPatch: {
                          propertyId: prop.id,
                          buildingId: bldg.id,
                          unitId: unit.id,
                          roomId: room.id,
                          groupId: grp.id,
                          instanceId: null,
                        },
                        hasInPort: true,
                        hasOutPort: gInstances.length > 0,
                      });
                      outEdges.push({
                        id: `edge-${room.id}-${grp.id}`,
                        fromId: room.id,
                        toId: grp.id,
                        color: gOpenIssues > 0 ? "var(--fl-danger)" : catMeta.tokenVar,
                        hot: ancestrySet.has(room.id) && ancestrySet.has(grp.id),
                        alert: gOpenIssues > 0,
                      });
                    }
                  } else {
                    cursorY += 140;
                  }

                  const rOpenIssues = dataset.issues.filter(
                    (iss) => !iss.archivedAt && iss.status !== "resolved" && iss.roomId === room.id
                  ).length;
                  const rPos = nodePositions[room.id] ?? {
                    x: COL_X.room,
                    y: (rStartY + Math.max(rStartY, cursorY - 140)) / 2,
                  };
                  outNodes.push({
                    id: room.id,
                    parentId: unit.id,
                    kind: "room",
                    title: room.label,
                    subtitle: `${rGroups.length} component group${rGroups.length === 1 ? "" : "s"}`,
                    hue: "var(--fl-loc-room)",
                    soft: "var(--fl-neutral-soft)",
                    deep: "var(--fl-loc-room-deep)",
                    x: rPos.x,
                    y: rPos.y,
                    level: 4,
                    expandable: rGroups.length > 0,
                    expanded: rExpanded,
                    openIssues: rOpenIssues,
                    badges: [
                      { label: `${rGroups.length} grp`, tone: "neutral" },
                      ...(rOpenIssues > 0
                        ? [{ label: `▲ ${rOpenIssues} open`, tone: "danger" as const }]
                        : []),
                    ],
                    detailLine: room.notes || room.roomType,
                    selectionPatch: {
                      propertyId: prop.id,
                      buildingId: bldg.id,
                      unitId: unit.id,
                      roomId: room.id,
                      groupId: null,
                      instanceId: null,
                    },
                    hasInPort: true,
                    hasOutPort: rGroups.length > 0,
                  });
                  outEdges.push({
                    id: `edge-${unit.id}-${room.id}`,
                    fromId: unit.id,
                    toId: room.id,
                    color: rOpenIssues > 0 ? "var(--fl-danger)" : "var(--fl-loc-room)",
                    hot: ancestrySet.has(unit.id) && ancestrySet.has(room.id),
                  });
                }
              } else {
                cursorY += 144;
              }

              const uPos = nodePositions[unit.id] ?? {
                x: COL_X.unit,
                y: (uStartY + Math.max(uStartY, cursorY - 144)) / 2,
              };
              const occ = uMetrics?.occupancy.currentStatus ?? "unknown";
              const uOpen = uMetrics?.unresolvedIssueCount ?? 0;
              const isCommon = unit.kind === "common_area";
              outNodes.push({
                id: unit.id,
                parentId: bldg.id,
                kind: isCommon ? "common_area" : "unit",
                title: isCommon ? unit.label : `Unit ${unit.label}`,
                subtitle: `${bldg.code} • ${
                  isCommon
                    ? "Common Area"
                    : `${unit.bedroomCount ?? "?"}bd / ${unit.bathroomCount ?? "?"}ba`
                }`,
                hue: isCommon ? "var(--fl-loc-common)" : "var(--fl-loc-unit)",
                soft: "var(--fl-accent-soft)",
                deep: isCommon ? "var(--fl-loc-common-deep)" : "var(--fl-loc-unit-deep)",
                x: uPos.x,
                y: uPos.y,
                level: 3,
                expandable: uRooms.length > 0,
                expanded: uExpanded,
                openIssues: uOpen,
                badges: [
                  {
                    label: OCCUPANCY_LABELS[occ],
                    tone: occ === "vacant" ? "vacant" : occ === "occupied" ? "occupied" : "neutral",
                  },
                  ...(uOpen > 0
                    ? [{ label: `▲ ${uOpen} open`, tone: "danger" as const }]
                    : [{ label: "✓ Clear", tone: "ok" as const }]),
                ],
                detailLine: `${uRooms.length} rooms • ${uMetrics?.groupCount ?? 0} groups`,
                selectionPatch: {
                  propertyId: prop.id,
                  buildingId: bldg.id,
                  unitId: unit.id,
                  roomId: null,
                  groupId: null,
                  instanceId: null,
                },
                hasInPort: true,
                hasOutPort: uRooms.length > 0,
              });
              outEdges.push({
                id: `edge-${bldg.id}-${unit.id}`,
                fromId: bldg.id,
                toId: unit.id,
                color: uOpen > 0 ? "var(--fl-danger)" : "var(--fl-loc-unit)",
                hot: ancestrySet.has(bldg.id) && ancestrySet.has(unit.id),
              });
            }

            if (bUnitsAll.length > bounded.length) {
              const hiddenCount = bUnitsAll.length - bounded.length;
              const ovId = `overflow-${bldg.id}`;
              outNodes.push({
                id: ovId,
                parentId: bldg.id,
                kind: "overflow",
                title: `+${hiddenCount} more units`,
                subtitle: "Expand batch or use List",
                hue: "var(--fl-accent)",
                soft: "var(--fl-accent-soft)",
                deep: "var(--fl-loc-building-deep)",
                x: COL_X.unit,
                y: cursorY,
                level: 3,
                expandable: false,
                expanded: false,
                openIssues: 0,
                badges: [{ label: "Bounded DOM", tone: "info" }],
                selectionPatch: {},
                hasInPort: true,
                hasOutPort: false,
              });
              outEdges.push({
                id: `edge-${bldg.id}-${ovId}`,
                fromId: bldg.id,
                toId: ovId,
                color: "var(--fl-line-3)",
                hot: false,
              });
              cursorY += 116;
            }
          } else {
            cursorY += 124;
          }

          let bOpen = 0;
          for (const u of bUnitsAll) {
            bOpen += metricsIndex.get(u.id)?.unresolvedIssueCount ?? 0;
          }
          const bPos = nodePositions[bldg.id] ?? {
            x: COL_X.building,
            y: (bStartY + Math.max(bStartY, cursorY - 124)) / 2,
          };
          outNodes.push({
            id: bldg.id,
            parentId: prop.id,
            kind: "building",
            title: bldg.name,
            subtitle: `${bldg.code} • ${bUnitsAll.length} matching units`,
            hue: "var(--fl-loc-building)",
            soft: "var(--fl-accent-soft)",
            deep: "var(--fl-loc-building-deep)",
            x: bPos.x,
            y: bPos.y,
            level: 2,
            expandable: bUnitsAll.length > 0,
            expanded: bExpanded,
            openIssues: bOpen,
            badges: [
              { label: `${bUnitsAll.length} units`, tone: "info" },
              ...(bOpen > 0 ? [{ label: `▲ ${bOpen} open`, tone: "danger" as const }] : []),
            ],
            detailLine: `${bldg.floors} floors`,
            selectionPatch: {
              propertyId: prop.id,
              buildingId: bldg.id,
              unitId: null,
              roomId: null,
              groupId: null,
              instanceId: null,
            },
            hasInPort: true,
            hasOutPort: bUnitsAll.length > 0,
          });
          outEdges.push({
            id: `edge-${prop.id}-${bldg.id}`,
            fromId: prop.id,
            toId: bldg.id,
            color: bOpen > 0 ? "var(--fl-danger)" : "var(--fl-loc-building)",
            hot: ancestrySet.has(prop.id) && ancestrySet.has(bldg.id),
          });
        }
      } else {
        cursorY += 130;
      }

      const pPos = nodePositions[prop.id] ?? {
        x: COL_X.property,
        y: (propStartY + Math.max(propStartY, cursorY - 130)) / 2,
      };
      outNodes.push({
        id: prop.id,
        parentId: null,
        kind: "property",
        title: prop.name,
        subtitle: `${prop.code} • ${propBuildings.length} buildings`,
        hue: "var(--fl-loc-property)",
        soft: "var(--fl-accent-soft)",
        deep: "var(--fl-loc-property-deep)",
        x: pPos.x,
        y: pPos.y,
        level: 1,
        expandable: propBuildings.length > 0,
        expanded: propExpanded,
        openIssues: totalOpen,
        badges: [
          { label: `${filteredUnits.length} visible`, tone: "info" },
          { label: totalOpen > 0 ? `▲ ${totalOpen} open` : "✓ Clear", tone: totalOpen > 0 ? "danger" : "ok" },
        ],
        detailLine: "Canonical root",
        selectionPatch: {
          propertyId: prop.id,
          buildingId: null,
          unitId: null,
          roomId: null,
          groupId: null,
          instanceId: null,
        },
        hasInPort: false,
        hasOutPort: propBuildings.length > 0,
      });
    }

    return { nodes: outNodes, edges: outEdges };
  }, [dataset, filteredUnits, metricsIndex, expandedSet, nodePositions, unitPageSize, selection.unitId, ancestrySet]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Z0 Orbit (<0.45), Z1 Survey (0.45..0.90), Z2 Detail (>=0.90)
  const semanticLevel: "Z0 ORBIT" | "Z1 SURVEY" | "Z2 DETAIL" =
    viewport.zoom < 0.45 ? "Z0 ORBIT" : viewport.zoom < 0.9 ? "Z1 SURVEY" : "Z2 DETAIL";

  const selectedId =
    selection.instanceId ??
    selection.groupId ??
    selection.roomId ??
    selection.unitId ??
    selection.buildingId ??
    selection.propertyId;

  function focusSelected(targetZoom?: number) {
    const el = containerRef.current;
    const vw = el?.clientWidth || 760;
    const vh = el?.clientHeight || 680;
    const z = targetZoom ?? Math.max(0.92, viewport.zoom);
    // Frame around selected room/unit/group chain so parent+child chain is immediately visible
    const anchor =
      (selection.roomId ? nodeMap.get(selection.roomId) : undefined) ??
      (selection.unitId ? nodeMap.get(selection.unitId) : undefined) ??
      (selectedId ? nodeMap.get(selectedId) : undefined) ??
      nodes[0];
    if (!anchor) return;
    const nextX = Math.round(vw * 0.34 - anchor.x * z);
    const nextY = Math.round(vh * 0.38 - anchor.y * z);
    onViewportChange({ x: nextX, y: nextY, zoom: z });
  }

  function fitAllNodes(targetZoom?: number) {
    if (nodes.length === 0) return;
    const el = containerRef.current;
    const vw = el?.clientWidth || 760;
    const vh = el?.clientHeight || 680;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + 220 > maxX) maxX = n.x + 220;
      if (n.y + 100 > maxY) maxY = n.y + 100;
    }
    const spanX = Math.max(240, maxX - minX);
    const spanY = Math.max(200, maxY - minY);
    const z =
      targetZoom ??
      Math.min(1.0, Math.max(0.28, Number(Math.min((vw - 64) / spanX, (vh - 96) / spanY).toFixed(2))));
    const nextX = Math.round((vw - spanX * z) / 2 - minX * z);
    const nextY = Math.round(Math.max(28, (vh - spanY * z) / 2 - minY * z));
    onViewportChange({ x: nextX, y: nextY, zoom: z });
  }

  // On initial mount, auto-frame the active branch cleanly inside the visible stage
  useEffect(() => {
    if (!autoFramedRef.current && nodes.length > 0) {
      autoFramedRef.current = true;
      focusSelected(0.92);
    }
  }, [nodes.length]);

  if (dataset.properties.length === 0) {
    return (
      <div
        className="fl-graph-viewport"
        style={{ display: "grid", placeItems: "center", cursor: "default" }}
      >
        <div className="fl-panel fl-fault" style={{ maxWidth: 440, textAlign: "center", padding: 24 }}>
          <div className="fl-wm" style={{ fontSize: 18 }}>
            FAULT<span className="fl-wm-slash">//</span>LINE
          </div>
          <div style={{ color: "var(--fl-text-3)", fontSize: 13 }}>
            Find structure among the chaos
          </div>
          <p style={{ margin: "6px 0", color: "var(--fl-text-2)", fontSize: 13.5 }}>
            No properties or units exist in this workspace yet. Create your first unit to initialize the canonical property topology.
          </p>
          {onCreateFirstProperty && (
            <button type="button" className="fl-btn fl-btn--primary" onClick={onCreateFirstProperty}>
              + Create First Property & Unit
            </button>
          )}
        </div>
      </div>
    );
  }

  function handleCanvasMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest(".fl-graph-node, .fl-graph-hud, .fl-graph-legend")) {
      return;
    }
    setIsPanning(true);
    panOrigin.current = { x: e.clientX, y: e.clientY, vx: viewport.x, vy: viewport.y };
  }

  function handleCanvasMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (dragNodeRef.current) {
      const drag = dragNodeRef.current;
      const dx = (e.clientX - drag.startClientX) / viewport.zoom;
      const dy = (e.clientY - drag.startClientY) / viewport.zoom;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        drag.moved = true;
        if (draggingNodeId !== drag.nodeId) setDraggingNodeId(drag.nodeId);
      }
      if (drag.moved) {
        onMoveNode(drag.nodeId, {
          x: Math.round(drag.origX + dx),
          y: Math.round(drag.origY + dy),
        });
      }
      return;
    }
    if (isPanning && panOrigin.current) {
      const dx = e.clientX - panOrigin.current.x;
      const dy = e.clientY - panOrigin.current.y;
      onViewportChange({
        ...viewport,
        x: Math.round(panOrigin.current.vx + dx),
        y: Math.round(panOrigin.current.vy + dy),
      });
    }
  }

  function handleCanvasMouseUp() {
    setIsPanning(false);
    setDraggingNodeId(null);
    panOrigin.current = null;
    dragNodeRef.current = null;
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.min(1.65, Math.max(0.24, Number((viewport.zoom * factor).toFixed(2))));
    onViewportChange({ ...viewport, zoom: nextZoom });
  }

  function focusNodeById(id: string) {
    const el = nodeRefs.current.get(id);
    if (el) el.focus();
  }

  function handleNodeKeyDown(e: React.KeyboardEvent<HTMLDivElement>, node: GraphNode, idx: number) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (node.kind === "overflow") onIncreaseUnitPage();
      else onSelectEntity(node.selectionPatch);
    } else if (e.key === " " && node.expandable) {
      e.preventDefault();
      onToggleExpand(node.id);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = nodes[(idx + 1) % nodes.length];
      if (next) focusNodeById(next.id);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = nodes[(idx - 1 + nodes.length) % nodes.length];
      if (prev) focusNodeById(prev.id);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (node.expandable && !node.expanded) {
        onToggleExpand(node.id);
      } else {
        const firstChild = nodes.find((n) => n.parentId === node.id);
        if (firstChild) focusNodeById(firstChild.id);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (node.expandable && node.expanded) {
        onToggleExpand(node.id);
      } else if (node.parentId) {
        focusNodeById(node.parentId);
      }
    }
  }

  const gridSpacing = Math.max(10, Math.round(24 * viewport.zoom));

  return (
    <div
      ref={containerRef}
      className={`fl-graph-viewport ${isPanning ? "fl-graph-viewport--panning" : ""}`}
      style={{
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
      }}
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={handleCanvasMouseMove}
      onMouseUp={handleCanvasMouseUp}
      onMouseLeave={handleCanvasMouseUp}
      onWheel={handleWheel}
      role="region"
      aria-label="Operational topology graph"
    >
      <div className="fl-graph-legend">
        <span className="fl-mono" style={{ color: "var(--fl-accent)" }}>
          {semanticLevel}
        </span>
        <span>•</span>
        <span className="fl-mono">{nodes.length} nodes</span>
        <span>•</span>
        <span>Drag nodes freely (layout ≠ containment)</span>
      </div>

      <div
        className="fl-graph-stage"
        role="tree"
        aria-label="Property canonical hierarchy tree"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        <svg
          width={2600}
          height={Math.max(1600, nodes.length * 130)}
          style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none", overflow: "visible" }}
          aria-hidden="true"
        >
          {edges.map((edge) => {
            const from = nodeMap.get(edge.fromId);
            const to = nodeMap.get(edge.toId);
            if (!from || !to) return null;
            const nodeWidth = semanticLevel === "Z0 ORBIT" ? 196 : 220;
            const x1 = from.x + nodeWidth;
            const y1 = from.y + 19;
            const x2 = to.x;
            const y2 = to.y + 19;
            const midX = (x1 + x2) / 2;
            const path = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
            return (
              <path
                key={edge.id}
                d={path}
                className={`fl-edge ${edge.hot ? "fl-edge--hot" : ""} ${
                  edge.alert ? "fl-edge--alert" : ""
                }`}
                stroke={edge.hot ? "var(--fl-accent)" : edge.color}
              />
            );
          })}
        </svg>

        {nodes.map((node, idx) => {
          const isSelected = selectedId === node.id;
          const isOrbit = semanticLevel === "Z0 ORBIT";
          const isDragging = draggingNodeId === node.id;
          const nodeStyle = {
            transform: `translate(${node.x}px, ${node.y}px)`,
            "--hue": node.hue,
            "--node-soft": node.soft,
            "--node-deep": node.deep,
          } as CSSProperties;

          return (
            <div
              key={node.id}
              ref={(el) => {
                if (el) nodeRefs.current.set(node.id, el);
                else nodeRefs.current.delete(node.id);
              }}
              role="treeitem"
              aria-level={node.level}
              aria-selected={isSelected}
              aria-expanded={node.expandable ? node.expanded : undefined}
              tabIndex={isSelected || idx === 0 ? 0 : -1}
              className={[
                "fl-graph-node",
                isSelected ? "fl-graph-node--selected" : "",
                node.openIssues > 0 ? "fl-graph-node--has-issues" : "",
                isOrbit ? "fl-graph-node--orbit" : "",
                isDragging ? "fl-graph-node--dragging" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={nodeStyle}
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                if (node.kind === "overflow") return;
                dragNodeRef.current = {
                  nodeId: node.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: node.x,
                  origY: node.y,
                  moved: false,
                };
              }}
              onClick={() => {
                if (dragNodeRef.current?.moved) return;
                if (node.kind === "overflow") {
                  onIncreaseUnitPage();
                  return;
                }
                onSelectEntity(node.selectionPatch);
              }}
              onKeyDown={(e) => { if (e.target === e.currentTarget) handleNodeKeyDown(e, node, idx); }}
            >
              {node.hasInPort && <span className="fl-port fl-port--in" aria-hidden="true" />}
              {node.hasOutPort && <span className="fl-port fl-port--out" aria-hidden="true" />}

              <div className={`fl-node-hd fl-fault ${isOrbit ? "fl-node-hd--orbit" : ""}`}>
                <span className="fl-node-glyph-box" aria-hidden="true">
                  <EntitySvgIcon kind={node.kind} category={node.category} />
                </span>

                <div className="fl-node-hd-text">
                  {!isOrbit && <div className="fl-graph-node-type">{node.kind.replace("_", " ")}</div>}
                  <div className="fl-graph-node-title" title={node.title}>
                    {node.title}
                  </div>
                </div>

                {isOrbit && node.openIssues > 0 && (
                  <span className="fl-issue-badge-dot" aria-label={`${node.openIssues} open issues`}>
                    {node.openIssues}
                  </span>
                )}

                {node.kind !== "overflow" && <EditButton kind={node.kind === "common_area" ? "unit" : node.kind}
                  id={node.id} label={node.title} onEdit={onEdit} />}
                {node.expandable && (
                  <button
                    type="button"
                    className="fl-node-expand-btn"
                    tabIndex={-1}
                    aria-label={node.expanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleExpand(node.id);
                    }}
                  >
                    {node.expanded ? "−" : "+"}
                  </button>
                )}
              </div>

              {!isOrbit && (
                <div className="fl-node-body">
                  <div style={{ fontSize: 12, color: "var(--fl-text-3)" }}>{node.subtitle}</div>
                  <div className="fl-graph-node-meta">
                    {node.badges.map((b, bIdx) => (
                      <span key={bIdx} className={`fl-pill fl-pill--${b.tone}`}>
                        {b.label}
                      </span>
                    ))}
                  </div>
                  {semanticLevel === "Z2 DETAIL" && node.detailLine && (
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--fl-text-3)",
                        borderTop: "1px solid var(--fl-line-1)",
                        paddingTop: 5,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {node.detailLine}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="fl-graph-hud" role="toolbar" aria-label="Graph viewport controls">
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() =>
            onViewportChange({
              ...viewport,
              zoom: Math.max(0.24, Number((viewport.zoom - 0.14).toFixed(2))),
            })
          }
          aria-label="Zoom out"
        >
          −
        </button>
        <span className="fl-mono" style={{ fontSize: 12, minWidth: 44, textAlign: "center", color: "var(--fl-text-1)" }}>
          {Math.round(viewport.zoom * 100)}%
        </span>
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() =>
            onViewportChange({
              ...viewport,
              zoom: Math.min(1.65, Number((viewport.zoom + 0.14).toFixed(2))),
            })
          }
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() => focusSelected(0.94)}
          title="Center camera on selected branch (Z2 Detail)"
        >
          Focus
        </button>
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() => fitAllNodes(0.36)}
          title="Zoom out to Z0 Orbit overview"
        >
          Orbit
        </button>
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() => fitAllNodes()}
        >
          Fit
        </button>
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={() => {
            onResetNodePositions();
            focusSelected(0.92);
          }}
        >
          Reset
        </button>
        <button
          type="button"
          className="fl-btn fl-btn--sm"
          onClick={onSwitchToList}
          title="Keyboard-first list alternative"
        >
          List
        </button>
      </div>
    </div>
  );
}
