import { type ReactNode, useId } from "react";

/**
 * The icons of the panels, full like the logo. Drawn on a grid of 20 and shown at 20: every straight edge is
 * on a whole pixel, so it is sharp on a screen at 100 %. Everywhere else: `icons.tsx`.
 */
const solid = (shape: ReactNode) =>
  function Icon() {
    return (
      <svg className="icon solid" viewBox="0 0 20 20" aria-hidden="true">
        {shape}
      </svg>
    );
  };

/** A shape with thin lines taken out of it. */
function Cut({ shape, children }: { shape: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20">
        <rect width="20" height="20" fill="#fff" />
        <g fill="none" stroke="#000" strokeLinecap="round">
          {children}
        </g>
      </mask>
      <g mask={`url("#${id}")`}>{shape}</g>
    </>
  );
}

const bubble = (
  <path d="M10 2a8 8 0 1 1-3.6 15.1L2.7 18a.6.6 0 0 1-.7-.7l.9-3.7A8 8 0 0 1 10 2z" />
);

export const Conversations = solid(
  <path d="M5 3h2v14H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8 3h7a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8z" />,
);
/** A map: to find one's way in a project. */
export const Understand = solid(
  <>
    <path d="M2 6.3a1.5 1.5 0 0 1 1-1.4l4-1.5v11.8l-3.7 1.4A1 1 0 0 1 2 15.7z" />
    <path d="M8 3.4 12 5v11.6L8 15z" />
    <path d="m13 5 3.7-1.6a1 1 0 0 1 1.3.9v9.4a1.5 1.5 0 0 1-1 1.4l-4 1.5z" />
  </>,
);
export const Files = solid(
  <>
    <path d="M4 3h3.6a2 2 0 0 1 1.5.7L10.2 5H16a2 2 0 0 1 2 2H2V5a2 2 0 0 1 2-2z" />
    <path d="M2 8h16v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" />
  </>,
);
export const Changes = solid(
  <path
    fillRule="evenodd"
    d="M5 2h7l5 5v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM9 6v2H7v2h2v2h2v-2h2V8h-2V6zM7 14v2h6v-2z"
  />,
);
export const Terminal = solid(
  <path
    fillRule="evenodd"
    d="M5 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM6.7 6.3a1 1 0 0 0-1.4 1.4L7.6 10l-2.3 2.3a1 1 0 0 0 1.4 1.4l3-3a1 1 0 0 0 0-1.4zM11 12v2h4v-2z"
  />,
);
export const Preview = solid(
  <Cut shape={<circle cx="10.5" cy="10.5" r="8" />}>
    <path d="M2 10.5h17" />
    <ellipse cx="10.5" cy="10.5" rx="3.5" ry="8.6" />
  </Cut>,
);
export const Artifacts = solid(
  <>
    <path d="M9.1 2.6a1 1 0 0 1 1.8 0l2.9 5a1 1 0 0 1-.9 1.4H7.1a1 1 0 0 1-.9-1.4z" />
    <circle cx="6" cy="14" r="4" />
    <rect x="11" y="10" width="7" height="8" rx="2" />
  </>,
);
export const Diagram = solid(
  <>
    <rect x="2" y="2" width="7" height="7" rx="2" />
    <rect x="11" y="11" width="7" height="7" rx="2" />
    <path d="M5 10h2v3a1 1 0 0 0 1 1h2v2H8a3 3 0 0 1-3-3z" />
  </>,
);
const second = (
  <path d="M13 8a5 5 0 0 1 4.4 7.3l.6 2.1a.5.5 0 0 1-.6.6l-2.1-.6A5 5 0 1 1 13 8z" />
);
/** One conversation, and one beside it. */
export const Aside = solid(
  <>
    <Cut shape={<path d="M8 2a6 6 0 1 1-2.8 11.3l-2.6.7a.5.5 0 0 1-.6-.6l.7-2.6A6 6 0 0 1 8 2z" />}>
      <g strokeWidth="2.6">{second}</g>
    </Cut>
    {second}
  </>,
);
export const Talk = solid(bubble);
