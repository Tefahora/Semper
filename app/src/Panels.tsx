import { type ReactNode, useLayoutEffect, useRef } from "react";
import { type DockHandle, type Menu, TO } from "./Dock";
import { panelIcon } from "./icons";
import { shortcut } from "./shortcuts";
import type { Movable, Panel } from "./layout";
import { t } from "./strings";

/** A menu where the user pressed, whole on the screen. */
export function MenuAt(props: {
  x: number;
  y: number;
  title?: string;
  /** Each line has an icon. */
  actions?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { x, y, title, actions, onClose, children } = props;
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = element.current!;
    if (!menu.matches(":popover-open")) menu.showPopover();
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(Math.min(x, innerWidth - width - 8), 8)}px`;
    menu.style.top = `${Math.max(Math.min(y, innerHeight - height - 8), 8)}px`;
    menu.querySelector<HTMLElement>("button")?.focus();
  }, [x, y]);
  return (
    <div
      ref={element}
      className={`menu place-menu ${actions ? "with-icons" : ""}`}
      popover="auto"
      onToggle={(event) => event.newState === "closed" && onClose()}
    >
      {title && <p>{title}</p>}
      {children}
    </div>
  );
}

/** Where a panel goes, for those who do not drag it. */
export function PanelMenu(props: {
  menu: Menu;
  open: boolean;
  dock: DockHandle | null;
  onClosePanel: (panel: Movable) => void;
  onClose: () => void;
}) {
  const { menu, open, dock, onClosePanel, onClose } = props;
  const { panel } = menu;
  const act = (work: () => void) => {
    onClose();
    work();
  };
  return (
    <MenuAt x={menu.x} y={menu.y} title={t.panels[panel]} onClose={onClose}>
      {/* The web page is a window over this one: it cannot go in another. */}
      {TO.filter((to) => to !== "window" || panel !== "preview").map((to) => (
        <button key={to} onClick={() => act(() => dock?.move(panel, to))}>
          {t.moveTo[to]}
        </button>
      ))}
      {open && <button onClick={() => act(() => onClosePanel(panel))}>{t.close}</button>}
    </MenuAt>
  );
}

/** Shows, hides and tells what each panel is. */
export function PanelButton(props: {
  panel: Panel;
  pressed: boolean;
  /** How many things there are to see. */
  count?: number;
  onClick: () => void;
  onMenu: (menu: Menu) => void;
}) {
  const { panel, pressed, count = 0, onClick, onMenu } = props;
  const Icon = panelIcon[panel];
  const keys = panel === "files" || panel === "changes" || panel === "terminal" || panel === "preview" || panel === "aside" ? shortcut(panel) : "";
  return (
    <button
      className="quiet"
      aria-pressed={pressed}
      aria-label={t.panels[panel]}
      title={`${t.panels[panel]}${keys && `  ${keys}`}\n${t.panelHint}`}
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault();
        const { left, bottom } = event.currentTarget.getBoundingClientRect();
        onMenu({ panel, x: left, y: bottom + 6 });
      }}
    >
      <Icon />
      {pressed && <span>{t.panels[panel]}</span>}
      {count > 0 && <b>{count}</b>}
    </button>
  );
}
