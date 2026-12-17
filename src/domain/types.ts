export type OccupancyState = "unknown" | "vacant" | "occupied";
export type ReadinessState = "unknown" | "ready" | "turnover" | "not_ready";
export type ConditionState =
  | "unknown"
  | "good"
  | "needs_attention"
  | "faulty"
  | "out_of_service";
export type IssuePriority = "low" | "medium" | "high" | "critical";
export type IssueStatus = "open" | "in_progress" | "resolved";

export type CoreCategory =
  | "electrical"
  | "lighting"
  | "plumbing"
  | "appliances"
  | "hvac"
  | "doors_hardware"
  | "windows"
  | "interior";

export type ComponentCategory = CoreCategory | (string & {});

export type RoomType =
  | "kitchen"
  | "living"
  | "bedroom"
  | "bathroom"
  | "half_bath"
  | "hallway"
  | "laundry"
  | "utility"
  | "exterior"
  | "common_corridor"
  | "mechanical"
  | "custom";

export type UnitKind = "unit" | "common_area";

export type ModuleId =
  | "explorer"
  | "repair"
  | "rebuild"
  | "rewire"
  | "restock"
  | "recall";

export type ViewMode = "graph" | "cards" | "list";
export type DatasetTier = "sample_small" | "scale_200" | "scale_4000" | "empty";
export type MotionPreference = "system" | "full" | "reduced" | "off";
export type DensityPreference = "comfortable" | "compact";
export type PanelSlot = "rail" | "workspace" | "inspector";

export interface PropertyRecord {
  id: string;
  name: string;
  code: string;
  notes: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BuildingRecord {
  id: string;
  propertyId: string;
  name: string;
  code: string;
  floors: number;
  notes: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UnitRecord {
  id: string;
  propertyId: string;
  buildingId: string;
  kind: UnitKind;
  label: string;
  floor?: string;
  bedroomCount: number | null;
  bathroomCount: number | null;
  readiness: ReadinessState;
  templateRef?: string;
  notes: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoomRecord {
  id: string;
  unitId: string;
  roomType: RoomType;
  label: string;
  notes: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComponentGroupRecord {
  id: string;
  unitId: string;
  roomId: string;
  category: ComponentCategory;
  functionalType: string;
  subtype?: string;
  /** null explicitly means UNKNOWN; never treat unknown as 0 */
  totalQuantity: number | null;
  attributes: Record<string, string | number | boolean>;
  condition: ConditionState;
  lastInspectedAt?: string;
  notes: string;
  brand?: string;
  model?: string;
  serial?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComponentInstanceRecord {
  id: string;
  groupId: string;
  unitId: string;
  roomId: string;
  locationLabel: string;
  condition: ConditionState;
  lastInspectedAt?: string;
  notes: string;
  brand?: string;
  model?: string;
  serial?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OccupancyTransitionRecord {
  id: string;
  unitId: string;
  status: OccupancyState;
  effectiveAt: string;
  recordedAt: string;
  note?: string;
  supersedesId?: string;
  correctionReason?: string;
}

export interface IssueRecord {
  id: string;
  unitId: string;
  roomId?: string;
  groupId?: string;
  instanceId?: string;
  title: string;
  description: string;
  priority: IssuePriority;
  status: IssueStatus;
  observedAt: string;
  notes: string;
  resolutionText?: string;
  resolvedAt?: string;
  workOrderId?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateGroupSpec {
  category: ComponentCategory;
  functionalType: string;
  subtype?: string;
  totalQuantity: number | null;
  attributes?: Record<string, string | number | boolean>;
  notes?: string;
}

export interface TemplateRoomSpec {
  roomType: RoomType;
  label: string;
  notes?: string;
  groups: TemplateGroupSpec[];
}

export interface UnitTemplateRecord {
  id: string;
  name: string;
  description: string;
  bedroomCount: number | null;
  bathroomCount: number | null;
  rooms: TemplateRoomSpec[];
}

export interface RecallLogEntry {
  id: string;
  timestamp: string;
  moduleId: ModuleId;
  action: string;
  summary: string;
  entityType?: "property" | "building" | "unit" | "room" | "group" | "instance" | "issue" | "occupancy";
  entityId?: string;
}

export interface CanonicalDataset {
  properties: PropertyRecord[];
  buildings: BuildingRecord[];
  units: UnitRecord[];
  rooms: RoomRecord[];
  componentGroups: ComponentGroupRecord[];
  componentInstances: ComponentInstanceRecord[];
  occupancyTransitions: OccupancyTransitionRecord[];
  issues: IssueRecord[];
  templates: UnitTemplateRecord[];
  recallLog: RecallLogEntry[];
}

export interface EntitySelection {
  propertyId: string | null;
  buildingId: string | null;
  unitId: string | null;
  roomId: string | null;
  groupId: string | null;
  instanceId: string | null;
  issueId: string | null;
}

export interface WorkspaceFilters {
  query: string;
  buildingId: string;
  occupancy: "all" | OccupancyState;
  readiness: "all" | ReadinessState;
  issueFilter: "all" | "unresolved" | "critical" | "clean";
  category: "all" | string;
}

export interface GraphViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WorkspacePreferences {
  activeModuleId: ModuleId;
  viewMode: ViewMode;
  datasetTier: DatasetTier;
  density: DensityPreference;
  pinnedUnitIds: string[];
  panelOrder: PanelSlot[];
  inspectorMode: "contextual" | "detail";
  reducedMotion: MotionPreference;
  graphViewport: GraphViewport;
  expandedNodeIds: string[];
  nodePositions: Record<string, { x: number; y: number }>;
  graphUnitPageSize: number;
  lastSelection?: EntitySelection;
}

export interface NavSnapshot {
  moduleId: ModuleId;
  viewMode: ViewMode;
  selection: EntitySelection;
  label: string;
  scrollTop: number;
}

export interface DesktopConnectionStatus {
  mode: "live_ipc" | "mock_browser";
  appVersion: string | null;
  message: string;
  checkedAt: string;
}

export interface OccupancySummary {
  currentStatus: OccupancyState;
  lastTransition: OccupancyTransitionRecord | null;
  vacantSince: string | null;
  vacancyDays: number | null;
  effectiveTimeline: OccupancyTransitionRecord[];
  supersededIds: Set<string>;
}

export interface RoomDiscrepancy {
  hasDiscrepancy: boolean;
  declaredBedrooms: number | null;
  surveyedBedrooms: number;
  declaredBathrooms: number | null;
  surveyedBathrooms: number;
  messages: string[];
}

export interface GroupCountBreakdown {
  totalQuantity: number | null;
  trackedCount: number;
  untrackedCount: number | null;
  quantityWarning: string | null;
}

export interface UnitDerivedMetrics {
  unitId: string;
  roomCount: number;
  groupCount: number;
  trackedInstanceCount: number;
  openIssueCount: number;
  inProgressIssueCount: number;
  unresolvedIssueCount: number;
  resolvedIssueCount: number;
  criticalIssueCount: number;
  faultyComponentCount: number;
  occupancy: OccupancySummary;
  discrepancy: RoomDiscrepancy;
}
