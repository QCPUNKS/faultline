import { useEffect, useRef, useState } from "react";
import { getEditorFields, type EntryKind, type OpenEditor } from "../state/entryEditor";

export function EditButton({ kind, id, label, onEdit }: { kind: EntryKind; id: string; label: string; onEdit: OpenEditor }) {
  return <button type="button" className="fl-btn fl-btn--sm" aria-label={`Edit ${label}`}
    onClick={event => { event.stopPropagation(); onEdit(kind, id); }}>Edit</button>;
}

export function EntryEditor({ kind, entry, onClose, onSave }: {
  kind: EntryKind; entry: object; onClose: () => void; onSave: (values: FormData) => { ok: boolean; error?: string };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const names = { group: "component group", instance: "tracked component", unit: "unit or common area" };
  return <dialog ref={dialog} className="fl-modal fl-edit-dialog" aria-labelledby="entry-editor-title" onCancel={onClose}
    onKeyDown={event => event.stopPropagation()}>
    <form onSubmit={event => {
      event.preventDefault();
      const result = onSave(new FormData(event.currentTarget));
      if (result.ok) onClose(); else setError(result.error ?? "Could not save changes.");
    }}>
      <h2 id="entry-editor-title">Edit {kind in names ? names[kind as keyof typeof names] : kind}</h2>
      {error && <p role="alert" className="fl-alert fl-alert--danger">{error}</p>}
      <div className="fl-field-grid">{getEditorFields(kind).map(field => {
        const value = Reflect.get(entry, field.key) ?? "";
        const props = { name: field.key, defaultValue: value, required: field.required };
        return <label key={field.key} className="fl-field">{field.label}
          {field.options ? <select {...props} className="fl-select">{Object.entries(field.options).map(([key, label]) =>
            <option key={key} value={key}>{label}</option>)}</select>
            : field.multiline ? <textarea {...props} className="fl-textarea" />
            : <input {...props} className="fl-input" type={field.step ? "number" : "text"} min={field.step ? 0 : undefined} step={field.step} />}
        </label>;
      })}</div>
      <div className="fl-row"><button type="submit" className="fl-btn fl-btn--primary">Save changes</button>
        <button type="button" className="fl-btn" onClick={onClose}>Cancel</button></div>
    </form>
  </dialog>;
}
