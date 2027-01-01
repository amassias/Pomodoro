import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import './AskDialog.css';

const stop = (event) => event.stopPropagation();

// React events cross portals, so they are stopped here before a parent dialog sees them as outside clicks.
const AskDialog = ({ title, message, input, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onAnswer }) => {
  const id = useId();
  const dialogRef = useRef(null);
  const [value, setValue] = useState(input?.value ?? '');
  const dismissed = input ? null : false;
  useDialogFocus({ open: true, onClose: () => onAnswer(dismissed), dialogRef });

  const submit = (event) => {
    event.preventDefault();
    onAnswer(input ? value.trim() : true);
  };

  return createPortal(
    <div className="ask-dialog-overlay" onPointerDown={stop} onClick={(event) => { stop(event); if (event.target === event.currentTarget) onAnswer(dismissed); }}>
      <div ref={dialogRef} className="ask-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={message ? `${id}-message` : undefined}>
        <form onSubmit={submit}>
        <h2 id={`${id}-title`}>{title}</h2>
        {message && <p id={`${id}-message`}>{message}</p>}
        {input && (
          <label>
            {input.label}
            <input value={value} onChange={(event) => setValue(event.target.value)} onFocus={(event) => event.target.select()} maxLength={input.maxLength} readOnly={input.readOnly} autoComplete="off" />
          </label>
        )}
        <div className="ask-dialog-actions">
          {cancelLabel && <button type="button" onClick={() => onAnswer(dismissed)}>{cancelLabel}</button>}
          <button type="submit" className={danger ? 'danger' : 'primary'} disabled={Boolean(input) && !value.trim()}>{confirmLabel}</button>
        </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default AskDialog;
