import { getCurrentWindow, Window as Frame } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import { t } from "./strings";

const Shape = ({ d }: { d: string }) => (
  <svg viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor">
    <path d={d} />
  </svg>
);

/** The frame of a window that this page has opened. */
async function frameOf(other: Window): Promise<Frame | null> {
  const inside = other as Window & {
    __TAURI_INTERNALS__?: { metadata: { currentWindow: { label: string } } };
  };
  const label = inside.__TAURI_INTERNALS__?.metadata.currentWindow.label;
  return label ? Frame.getByLabel(label) : null;
}

/** Those of a window of panels. */
export function OtherWindowButtons({ of }: { of: Window }) {
  const [frame, setFrame] = useState<Frame | null>(null);
  useEffect(() => void frameOf(of).then(setFrame, console.warn), [of]);
  return frame && <WindowButtons of={frame} />;
}

/** The window has no frame of Windows: these are its buttons. */
export function WindowButtons({ of: page = getCurrentWindow() }: { of?: Frame }) {
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const look = () => void page.isMaximized().then(setLarge, console.warn);
    look();
    const listening = page.onResized(look);
    return () => void listening.then((stop) => stop());
  }, [page.label]);
  const size = large ? t.restoreWindow : t.enlargeWindow;
  return (
    <div className="window-buttons">
      <button aria-label={t.shrinkWindow} title={t.shrinkWindow} onClick={() => void page.minimize()}>
        <Shape d="M0 5.500h10" />
      </button>
      <button aria-label={size} title={size} onClick={() => void page.toggleMaximize()}>
        <Shape d={large ? "M.500 2.500h7v7h-7zM2.500 2.500v-2h7v7h-2" : "M.500 .500h9v9h-9z"} />
      </button>
      <button className="leave" aria-label={t.closeWindow} title={t.closeWindow} onClick={() => void page.close()}>
        <Shape d="M.500 .500l9 9M9.500 .500l-9 9" />
      </button>
    </div>
  );
}
