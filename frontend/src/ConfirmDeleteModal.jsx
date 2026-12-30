import { useEffect, useRef, useState } from 'react';

export default function ConfirmDeleteModal({ name, detail, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const cancel = useRef(null);
  const confirm = async () => {
    setBusy(true);
    await onConfirm();
    onClose();
  };
  useEffect(() => cancel.current.focus(), []);
  // Enter activates the focused button, so it never deletes by accident: Tab to Delete first.
  return (
    <div className="overlay" onMouseDown={() => !busy && onClose()} onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={`Delete ${name}`} onMouseDown={(e) => e.stopPropagation()}>
        <h3>Delete {name}?</h3>
        <p>{detail} This cannot be undone.</p>
        <div className="actions">
          <button ref={cancel} disabled={busy} onClick={onClose}>Cancel</button>
          <button className="danger" disabled={busy} onClick={confirm}>{busy ? 'Deleting...' : 'Delete'}</button>
        </div>
      </div>
    </div>
  );
}
