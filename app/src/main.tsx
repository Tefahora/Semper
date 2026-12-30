import { createRoot } from "react-dom/client";
import { App } from "./App";
import { apply, preferences, subscribe } from "./preferences";
import { showTips } from "./tips";
import { applyZoom, showZoom, zoomWithWheel } from "./zoom";
import "./style.css";

apply();
zoomWithWheel(window);
showZoom(window);
showTips(window);
let zoomed = 100;
const follow = () => {
  if (preferences().zoom === zoomed) return;
  zoomed = preferences().zoom;
  void applyZoom().catch(console.warn);
};
follow();
subscribe(follow);

// What moves without end keeps the same time: the window is drawn once for all of them, not once for each.
document.addEventListener("animationstart", () => {
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getTiming().iterations === Infinity) animation.startTime = 0;
  }
});

// This is an application, not a page: nothing reloads it, and no file dropped beside its place replaces it.
document.addEventListener("contextmenu", (event) => {
  const field = (event.target as Element).closest("input, textarea, [contenteditable=true]");
  if (!field && getSelection()?.isCollapsed !== false) event.preventDefault();
});
for (const kind of ["dragover", "drop"] as const) {
  window.addEventListener(kind, (event) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
}

createRoot(document.getElementById("root")!).render(<App />);
