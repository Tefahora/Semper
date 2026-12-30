// Describes the visible page as text. Runs inside it, so it must leave no trace
// but the references that later actions use.
(() => {
  const known = (window.__semper ??= { count: 0, names: new WeakMap(), elements: new Map() });
  const reference = (element) => {
    let name = known.names.get(element);
    if (!name) {
      name = `ref_${++known.count}`;
      known.names.set(element, name);
      known.elements.set(name, new WeakRef(element));
    }
    return name;
  };
  const usable =
    "a[href],button,input,select,textarea,summary,[onclick],[contenteditable=''],[contenteditable='true'],[tabindex]:not([tabindex='-1']),[role=button],[role=link],[role=tab],[role=checkbox],[role=switch],[role=menuitem],[role=option],[role=radio]";
  const roles = { A: "link", BUTTON: "button", SELECT: "select", TEXTAREA: "field", SUMMARY: "button", IMG: "image" };
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  const lines = [];
  let size = 0;
  const add = (depth, text) => {
    size += text.length;
    if (size < 28000) lines.push("  ".repeat(Math.min(depth, 12)) + text);
  };
  /** What the style writes before or after an element. Not the icons of a font, which are no letters. */
  const styled = (node, place) => {
    const { content, display, visibility } = getComputedStyle(node, place);
    if (!content.includes('"') || display === "none" || visibility !== "visible") return "";
    // After a slash is what is said aloud.
    const said = `${content.split('" / ')[0]}"`.matchAll(/"((?:[^"\\]|\\.)*)"/g);
    const text = clean([...said].map(([, text]) => text.replace(/\\(.)/g, "$1")).join(""));
    return /[\p{L}\p{N}]/u.test(text) ? text : "";
  };
  const walk = (node, depth) => {
    if (size > 28000) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = clean(node.data);
      if (text) add(depth, text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg)$/.test(node.tagName)) return;
    if (!node.checkVisibility({ visibilityProperty: true }) && getComputedStyle(node).display !== "contents") return;
    if (node.getAttribute("aria-hidden") === "true") return;
    const label = clean(node.getAttribute("aria-label") ?? node.labels?.[0]?.innerText ?? node.alt ?? node.placeholder ?? node.title);
    if (node.matches(usable)) {
      const role = node.getAttribute("role") ?? (node.tagName === "INPUT" ? `${node.type} field` : (roles[node.tagName] ?? "element"));
      const parts = [role, JSON.stringify(label || clean(node.innerText).slice(0, 120)), `[${reference(node)}]`];
      if (node.type === "password" || /password|one-time-code|cc-/.test(node.getAttribute("autocomplete") ?? "")) parts.push(node.value ? "value hidden" : "empty");
      else if (node.type === "checkbox" || node.type === "radio") parts.push(node.checked ? "checked" : "not checked");
      else if (node.tagName === "SELECT") parts.push(`value ${JSON.stringify(node.selectedOptions[0]?.text ?? "")}`);
      else if ("value" in node && node.tagName !== "BUTTON") parts.push(`value ${JSON.stringify(node.value)}`);
      if (node.disabled) parts.push("disabled");
      if (node.getAttribute("aria-expanded")) parts.push(`expanded ${node.getAttribute("aria-expanded")}`);
      if (node.getAttribute("aria-selected") === "true") parts.push("selected");
      add(depth, parts.join(" "));
      return;
    }
    if (node.tagName === "IMG") return add(depth, `image ${JSON.stringify(label)}`);
    if (/^H[1-6]$/.test(node.tagName)) return add(depth, `${"#".repeat(Number(node.tagName[1]))} ${clean(node.innerText)}`);
    if (node.tagName === "IFRAME") return add(depth, `frame ${node.src}`);
    const inside = node.shadowRoot ?? node;
    const deeper = /^(UL|OL|TABLE|TR|NAV|MAIN|HEADER|FOOTER|SECTION|FORM|DIALOG|ASIDE)$/.test(node.tagName);
    if (deeper) add(depth, node.tagName.toLowerCase() + (label ? ` ${JSON.stringify(label)}` : ""));
    const within = deeper ? depth + 1 : depth;
    const [before, after] = [styled(node, "::before"), styled(node, "::after")];
    if (before) add(within, before);
    for (const child of inside.childNodes) walk(child, within);
    if (after) add(within, after);
  };
  if (document.body) walk(document.body, 0);
  if (size >= 28000) lines.push("(cut: the page is long)");
  return `${document.title}\n${location.href}\n\n${lines.join("\n")}`;
})()
