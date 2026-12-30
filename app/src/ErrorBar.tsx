import { t } from "./strings";

export function ErrorBar({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="error" role="alert">
      <p>{text}</p>
      <button className="quiet" onClick={onClose}>
        {t.close}
      </button>
    </div>
  );
}
