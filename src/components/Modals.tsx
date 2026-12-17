import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type {
  BuildingRecord,
  OccupancyState,
  ReadinessState,
  UnitKind,
  UnitRecord,
  UnitTemplateRecord,
} from "../domain/types";
import { formatFunctionalType } from "../domain/catalog";

/** Native modal dialog: traps focus, closes on Escape and returns focus to the opener. */
function Dialog({
  label,
  className = "",
  onClose,
  children,
}: {
  label: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className={`fl-modal fl-edit-dialog ${className}`}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}

interface NewUnitModalProps {
  buildings: BuildingRecord[];
  templates: UnitTemplateRecord[];
  onClose: () => void;
  onCreate: (input: {
    buildingId: string;
    propertyName?: string;
    buildingName?: string;
    label: string;
    kind: UnitKind;
    floor?: string;
    bedroomCount: number | null;
    bathroomCount: number | null;
    readiness: ReadinessState;
    initialOccupancy: OccupancyState;
    templateId?: string;
    notes?: string;
  }) => { ok: boolean; error?: string };
}

export function NewUnitModal({ buildings, templates, onClose, onCreate }: NewUnitModalProps) {
  const isFirstRun = buildings.length === 0;
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? "");
  const [propertyName, setPropertyName] = useState("");
  const [buildingName, setBuildingName] = useState("");
  const [kind, setKind] = useState<UnitKind>("unit");
  const [label, setLabel] = useState("");
  const [floor, setFloor] = useState("2");
  const [beds, setBeds] = useState("2");
  const [baths, setBaths] = useState("1.5");
  const [occupancy, setOccupancy] = useState<OccupancyState>("vacant");
  const [readiness, setReadiness] = useState<ReadinessState>("turnover");
  const [templateId, setTemplateId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const selectedTemplate = templates.find((t) => t.id === templateId) ?? null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = onCreate({
      buildingId,
      propertyName,
      buildingName,
      kind,
      label,
      floor,
      bedroomCount: kind === "common_area" || beds.trim() === "" ? null : Number(beds),
      bathroomCount: kind === "common_area" || baths.trim() === "" ? null : Number(baths),
      readiness,
      initialOccupancy: occupancy,
      templateId: templateId || undefined,
      notes,
    });
    if (res.ok) {
      onClose();
    } else {
      setError(res.error ?? "Validation error.");
    }
  }

  return (
    <Dialog label="Create new unit" onClose={onClose}>
      <form className="fl-dialog-body" onSubmit={handleSubmit}>
        <div className="fl-row-between">
          <strong className="fl-mono">CREATE UNIT OR COMMON AREA</strong>
          <button type="button" className="fl-btn fl-btn--sm" onClick={onClose}>
            Esc
          </button>
        </div>

        {error && <div className="fl-alert fl-alert--danger">{error}</div>}

        <div className="fl-field-grid">
          {isFirstRun ? (
            <>
              <div className="fl-field">
                <label htmlFor="nu-property">Property name</label>
                <input
                  id="nu-property"
                  className="fl-input"
                  data-autofocus
                  required
                  value={propertyName}
                  onChange={(e) => setPropertyName(e.target.value)}
                  placeholder="Enter your property name"
                />
              </div>
              <div className="fl-field">
                <label htmlFor="nu-building-name">Building name (optional)</label>
                <input
                  id="nu-building-name"
                  className="fl-input"
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  placeholder="Building A"
                />
              </div>
            </>
          ) : (
            <div className="fl-field">
              <label htmlFor="nu-bldg">Building</label>
              <select
                id="nu-bldg"
                className="fl-select"
                value={buildingId}
                onChange={(e) => setBuildingId(e.target.value)}
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="fl-field">
            <label htmlFor="nu-kind">Kind</label>
            <select
              id="nu-kind"
              className="fl-select"
              value={kind}
              onChange={(e) => setKind(e.target.value as UnitKind)}
            >
              <option value="unit">Unit</option>
              <option value="common_area">Common Area</option>
            </select>
          </div>
          <div className="fl-field">
            <label htmlFor="nu-label">Label (e.g. 204, 203A)</label>
            <input
              id="nu-label"
              className="fl-input"
              data-autofocus={isFirstRun ? undefined : true}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="204"
            />
          </div>
          <div className="fl-field">
            <label htmlFor="nu-floor">Floor (optional)</label>
            <input
              id="nu-floor"
              className="fl-input"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
            />
          </div>
          {kind === "unit" && (
            <>
              <div className="fl-field">
                <label htmlFor="nu-beds">Bedrooms (blank = unknown)</label>
                <input
                  id="nu-beds"
                  type="number"
                  min="0"
                  step="1"
                  className="fl-input"
                  value={beds}
                  onChange={(e) => setBeds(e.target.value)}
                />
              </div>
              <div className="fl-field">
                <label htmlFor="nu-baths">Bathrooms (0.5 steps)</label>
                <input
                  id="nu-baths"
                  type="number"
                  min="0"
                  step="0.5"
                  className="fl-input"
                  value={baths}
                  onChange={(e) => setBaths(e.target.value)}
                />
              </div>
            </>
          )}
          <div className="fl-field">
            <label htmlFor="nu-occ">Initial Occupancy</label>
            <select
              id="nu-occ"
              className="fl-select"
              value={occupancy}
              onChange={(e) => setOccupancy(e.target.value as OccupancyState)}
            >
              <option value="unknown">Unknown</option>
              <option value="vacant">Vacant</option>
              <option value="occupied">Occupied</option>
            </select>
          </div>
          <div className="fl-field">
            <label htmlFor="nu-ready">Maintenance Readiness</label>
            <select
              id="nu-ready"
              className="fl-select"
              value={readiness}
              onChange={(e) => setReadiness(e.target.value as ReadinessState)}
            >
              <option value="unknown">Unknown</option>
              <option value="ready">Ready</option>
              <option value="turnover">Turnover</option>
              <option value="not_ready">Not Ready</option>
            </select>
          </div>
        </div>

        <div className="fl-field">
          <label htmlFor="nu-tpl">Optional Composition Template (preview below)</label>
          <select
            id="nu-tpl"
            className="fl-select"
            value={templateId}
            onChange={(e) => {
              const id = e.target.value;
              setTemplateId(id);
              const t = templates.find((item) => item.id === id);
              if (t) {
                setBeds(t.bedroomCount === null ? "" : String(t.bedroomCount));
                setBaths(t.bathroomCount === null ? "" : String(t.bathroomCount));
              }
            }}
          >
            <option value="">Blank (no pre-filled rooms)</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {selectedTemplate && (
          <div className="fl-panel" style={{ fontSize: 12 }}>
            <strong>Template Preview: {selectedTemplate.name}</strong>
            <span style={{ color: "var(--fl-text-3)" }}>{selectedTemplate.description}</span>
            <div>
              {selectedTemplate.rooms.map((r, idx) => (
                <div key={idx}>
                  • <strong>{r.label}</strong>:{" "}
                  {r.groups.map((g) => `${formatFunctionalType(g.functionalType)} (${g.totalQuantity ?? "?"})`).join(", ")}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="fl-field">
          <label htmlFor="nu-notes">Notes</label>
          <textarea
            id="nu-notes"
            className="fl-textarea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="fl-row">
          <button type="submit" className="fl-btn fl-btn--primary">
            Create Unit
          </button>
          <button type="button" className="fl-btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface DuplicateModalProps {
  sourceUnit: UnitRecord;
  buildings: BuildingRecord[];
  onClose: () => void;
  onDuplicate: (sourceUnitId: string, targetBuildingId: string, newLabel: string) => { ok: boolean; error?: string };
}

export function DuplicateModal({
  sourceUnit,
  buildings,
  onClose,
  onDuplicate,
}: DuplicateModalProps) {
  const [targetBuildingId, setTargetBuildingId] = useState(sourceUnit.buildingId);
  const [newLabel, setNewLabel] = useState(`${sourceUnit.label}B`);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = onDuplicate(sourceUnit.id, targetBuildingId, newLabel);
    if (res.ok) onClose();
    else setError(res.error ?? "Duplicate failed.");
  }

  return (
    <Dialog label="Duplicate unit composition" onClose={onClose}>
      <form className="fl-dialog-body" onSubmit={handleSubmit}>
        <div className="fl-row-between">
          <strong className="fl-mono">DUPLICATE UNIT {sourceUnit.label} COMPOSITION</strong>
          <button type="button" className="fl-btn fl-btn--sm" onClick={onClose}>
            Esc
          </button>
        </div>
        <div className="fl-alert fl-alert--info">
          <span>
            Copies rooms and component groups <strong>ONLY</strong>. Fresh stable IDs are created; occupancy history, tracked instances, issues, and inspection notes are never copied.
          </span>
        </div>
        {error && <div className="fl-alert fl-alert--danger">{error}</div>}
        <div className="fl-field-grid">
          <div className="fl-field">
            <label htmlFor="dup-bldg">Target Building</label>
            <select
              id="dup-bldg"
              className="fl-select"
              value={targetBuildingId}
              onChange={(e) => setTargetBuildingId(e.target.value)}
            >
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="fl-field">
            <label htmlFor="dup-label">New Unit Label</label>
            <input
              id="dup-label"
              className="fl-input"
              data-autofocus
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
            />
          </div>
        </div>
        <div className="fl-row">
          <button type="submit" className="fl-btn fl-btn--primary">
            Duplicate Composition
          </button>
          <button type="button" className="fl-btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface TemplateModalProps {
  unit: UnitRecord;
  templates: UnitTemplateRecord[];
  onClose: () => void;
  onApply: (unitId: string, templateId: string) => { ok: boolean; error?: string };
}

export function TemplateModal({ unit, templates, onClose, onApply }: TemplateModalProps) {
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const tpl = templates.find((t) => t.id === selectedId) ?? null;

  return (
    <Dialog label="Apply composition template" onClose={onClose}>
      <div className="fl-dialog-body">
        <div className="fl-row-between">
          <strong className="fl-mono">APPLY TEMPLATE TO UNIT {unit.label}</strong>
          <button type="button" className="fl-btn fl-btn--sm" onClick={onClose}>
            Esc
          </button>
        </div>
        {error && <div role="alert" className="fl-alert fl-alert--danger">{error}</div>}
        <div className="fl-field">
          <label htmlFor="tpl-select">Select Template</label>
          <select
            id="tpl-select"
            className="fl-select"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        {tpl && (
          <div className="fl-panel" style={{ fontSize: 12 }}>
            <strong>Preview ({tpl.rooms.length} rooms to append)</strong>
            <span style={{ color: "var(--fl-text-3)" }}>{tpl.description}</span>
            {tpl.rooms.map((r, idx) => (
              <div key={idx}>
                • <strong>{r.label}</strong>:{" "}
                {r.groups.map((g) => `${formatFunctionalType(g.functionalType)} (${g.totalQuantity ?? "?"})`).join(", ")}
              </div>
            ))}
          </div>
        )}
        <div className="fl-row">
          <button
            type="button"
            className="fl-btn fl-btn--primary"
            disabled={!tpl}
            onClick={() => {
              if (!tpl) return;
              const res = onApply(unit.id, tpl.id);
              if (res.ok) onClose();
              else setError(res.error ?? "Could not apply this template.");
            }}
          >
            Apply Template Composition
          </button>
          <button type="button" className="fl-btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export function UnsavedChangesModal({
  onSaveAndContinue,
  onDiscardAndContinue,
  onKeepEditing,
}: {
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onKeepEditing: () => void;
}) {
  return (
    <Dialog label="Unsaved changes" className="fl-fault" onClose={onKeepEditing}>
      <div className="fl-dialog-body">
        <strong className="fl-mono" style={{ color: "var(--fl-text-1)" }}>
          UNSAVED EDITS IN UNIT PROFILE
        </strong>
        <p style={{ margin: 0, color: "var(--fl-text-2)", fontSize: 13.5 }}>
          You have unsaved profile changes, wanna save? or leave?
        </p>
        <div className="fl-row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="fl-btn" onClick={onKeepEditing}>
            Keep Editing
          </button>
          <button type="button" className="fl-btn fl-btn--danger" onClick={onDiscardAndContinue}>
            Discard
          </button>
          <button type="button" className="fl-btn fl-btn--primary" onClick={onSaveAndContinue}>
            Save & Continue
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const rows = [
    ["/ or Ctrl+K", "Focus global search across units, rooms, components & issues"],
    ["Alt + 1..6", "Switch active module (Explorer, RE:PAIR, RE:BUILD, RE:WIRE, RE:STOCK, RE:CALL)"],
    ["Ctrl + J", "Jump directly to RE:CALL chronological progress journal"],
    ["G / C / L", "Switch workspace view mode: Graph / Cards / Compact List"],
    ["N", "Open Create Unit / Common Area dialog"],
    ["Alt + ← / →", "Navigate Back / Forward through preserved selection history"],
    ["Arrows / Enter / Space", "Traverse Graph tree items, select, or toggle branch expansion"],
    ["Esc", "Close active dialog"],
    ["?", "Open this keyboard shortcuts overlay"],
  ];

  return (
    <Dialog label="Keyboard shortcuts" onClose={onClose}>
      <div className="fl-dialog-body">
        <div className="fl-row-between">
          <strong className="fl-mono">KEYBOARD SHORTCUTS — FAULT//LINE</strong>
          <button type="button" className="fl-btn fl-btn--sm" onClick={onClose}>
            Esc
          </button>
        </div>
        <div className="fl-panel">
          {rows.map(([kbd, desc]) => (
            <div
              key={kbd}
              className="fl-row-between"
              style={{ padding: "4px 0", borderBottom: "1px solid var(--fl-line-1)" }}
            >
              <span className="fl-pill fl-pill--info fl-mono">{kbd}</span>
              <span style={{ fontSize: 12.5, color: "var(--fl-text-2)", flex: 1, textAlign: "right" }}>
                {desc}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}




// Created By: Jevante Boxley All Rights Reserved
// QCPUNKS: X-[III]-X