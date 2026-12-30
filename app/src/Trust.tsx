import { useState } from "react";
import { t } from "./strings";

/** Asked before any agent starts in a folder: its settings can run commands. */
export function Trust(props: { folder: string; onTrust: () => Promise<unknown>; onClose: () => void }) {
  const { folder, onTrust, onClose } = props;
  const [busy, setBusy] = useState(false);
  const trust = async () => {
    setBusy(true);
    await onTrust();
    setBusy(false);
  };
  return (
    <section className="trust">
      <h1>{t.trustTitle}</h1>
      <p className="folder">{folder}</p>
      <p>{t.trustText}</p>
      <div className="actions">
        {/* First, so that Enter alone does not give trust. */}
        <button autoFocus onClick={onClose}>{t.cancel}</button>
        <button className="primary" disabled={busy} onClick={() => void trust()}>
          {t.trust}
        </button>
      </div>
    </section>
  );
}
