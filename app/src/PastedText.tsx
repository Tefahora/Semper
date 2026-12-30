import { useState } from "react";
import { Dialog } from "./Dialogs";
import { lineCount } from "./pasted";
import { t } from "./strings";

/** A long text that the user pasted: its size, and all of it when it is opened. */
export function Pasted(props: {
  text: string;
  /** While the message is being written: takes it out, or puts it among the words. */
  onRemove?: () => void;
  onInsert?: () => void;
}) {
  const { text, onRemove, onInsert } = props;
  const [open, setOpen] = useState(false);
  const name = t.pastedText(lineCount(text));
  return (
    <>
      <button type="button" className="document" title={text.trim().slice(0, 200)} onClick={() => setOpen(true)}>
        {name}
      </button>
      {open && (
        <Dialog label={name} wide onClose={() => setOpen(false)}>
          <h2>{name}</h2>
          <pre className="pasted">{text}</pre>
          <div className="actions">
            {onRemove && (
              <button type="button" onClick={onRemove}>
                {t.removePasted}
              </button>
            )}
            {onInsert && (
              <button type="button" onClick={onInsert}>
                {t.insertPasted}
              </button>
            )}
            <button type="button" autoFocus onClick={() => setOpen(false)}>
              {t.close}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
