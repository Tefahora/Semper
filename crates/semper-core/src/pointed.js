/* Added to a page of an agent in its panel, on one line: see POINTED in artifacts.rs. Comments only in this form. */
(() => {
  const say = (told) => parent.postMessage(told, "*");
  /* In a window of its own, the panel is still spoken for by the main one. */
  const ours = (source) => source === parent || (!!source && source === parent.opener);
  const failed = (what) => {
    const words = String(what).slice(0, 300);
    /* Alone, it is taken for its agent, that asks for them (export.rs). */
    if (parent === window) (self.__semperFailed ??= []).push(words);
    say({ failed: words });
  };
  addEventListener("error", (event) => {
    const { message, lineno, target } = event;
    if (message) failed(lineno ? `${message} (${lineno})` : message);
    else if (target?.src || target?.href) failed(`${target.localName}: ${target.src || target.href}`);
  }, true);
  addEventListener("unhandledrejection", ({ reason }) => failed(reason?.message ?? reason));
  addEventListener("wheel", (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    say({ wheel: event.deltaY });
  }, { passive: false });
  /* Its next version opens where the reader was. What draws itself late gets some time, unless they scroll. */
  addEventListener("scroll", () => say({ scrolled: scrollY }), { passive: true });
  let theirs = false;
  for (const kind of ["wheel", "pointerdown", "keydown"]) addEventListener(kind, () => (theirs = true), { passive: true });
  const back = (to, until) => {
    if (theirs) return;
    scrollTo({ top: to, behavior: "instant" });
    if (Math.abs(scrollY - to) > 2 && performance.now() < until) setTimeout(back, 100, to, until);
  };
  addEventListener("message", ({ source, data }) => {
    if (ours(source) && typeof data?.back === "number") back(data.back, performance.now() + 2000);
  });
  let frame = null;
  let on = null;
  const stop = () => {
    frame?.remove();
    frame = on = null;
    document.documentElement.style.removeProperty("cursor");
  };
  const place = () => {
    if (!frame || !on) return;
    const { x, y, width, height } = on.getBoundingClientRect();
    Object.assign(frame.style, { left: `${x - 2}px`, top: `${y - 2}px`, width: `${width + 4}px`, height: `${height + 4}px` });
  };
  const where = (element) => {
    const steps = [];
    for (let at = element; at && at !== document.documentElement && steps.length < 5; at = at.parentElement) {
      if (at.id) {
        steps.unshift(`#${CSS.escape(at.id)}`);
        break;
      }
      const same = [...(at.parentElement?.children ?? [])].filter((one) => one.localName === at.localName);
      steps.unshift(same.length > 1 ? `${at.localName}:nth-of-type(${same.indexOf(at) + 1})` : at.localName);
    }
    return steps.join(" > ");
  };
  addEventListener("message", ({ source, data }) => {
    if (!ours(source) || data?.point === undefined) return;
    stop();
    if (!data.point) return;
    frame = document.createElement("div");
    frame.style.cssText = `all:initial;position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;border:2px solid ${data.point};border-radius:4px;box-shadow:0 0 0 2px #fff;background:color-mix(in srgb, ${data.point} 14%, transparent);width:0;height:0`;
    document.documentElement.append(frame);
    document.documentElement.style.setProperty("cursor", "crosshair", "important");
  });
  addEventListener("pointermove", ({ target }) => {
    if (!frame || !(target instanceof Element) || target === document.documentElement) return;
    on = target;
    place();
  }, true);
  addEventListener("scroll", place, true);
  for (const kind of ["pointerdown", "pointerup", "mousedown", "mouseup", "click"]) {
    addEventListener(kind, (event) => {
      if (!frame) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (kind !== "click") return;
      const element = event.target;
      stop();
      if (element instanceof Element) say({ pointed: { where: where(element), html: element.outerHTML.slice(0, 600) } });
    }, true);
  }
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!frame) return say({ left: true });
    event.preventDefault();
    stop();
    say({ pointed: null });
  }, true);
})();
