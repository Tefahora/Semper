/** The conversation the user is in, of the two on the screen. */
export const HERE = "main.here";

/** The questions about it. */
export const APART = ".aside-panel";

/** Back to the message. */
export function focusField(where = HERE) {
  document.querySelector<HTMLElement>(`${where} .composer textarea`)?.focus();
}
