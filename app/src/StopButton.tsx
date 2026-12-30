import { useState } from "react";
import { t } from "./strings";

export function StopButton(props: {
  onStop: () => Promise<unknown>;
  label?: string;
  className?: string;
}) {
  const { onStop, label = t.stop, className = "stop" } = props;
  const [stopping, setStopping] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={stopping}
      onClick={() => {
        setStopping(true);
        void onStop().finally(() => setStopping(false));
      }}
    >
      {stopping ? t.stopping : label}
    </button>
  );
}
