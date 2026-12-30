import type { ReactNode } from "react";

/** A setting and what changes it. */
export function Line(props: { label: string; note?: string; children: ReactNode }) {
  const { label, note, children } = props;
  return (
    <div className="preference">
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
      {children}
    </div>
  );
}
