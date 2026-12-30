/** What the page keeps on this computer. */

export function stored<T>(key: string): Partial<T> {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}) as Partial<T>;
  } catch {
    return {};
  }
}

/** Never fails: without room left, it lasts until the app closes. */
export function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (problem) {
    console.warn(problem);
  }
}

/** Keeps what is being typed: not at each key, and always before the page goes. */
export function keeper(key: string, value: () => unknown): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const write = () => {
    clearTimeout(timer);
    timer = undefined;
    keep(key, value());
  };
  window.addEventListener("pagehide", () => {
    if (timer) write();
  });
  return () => void (timer ??= setTimeout(write, 400));
}
