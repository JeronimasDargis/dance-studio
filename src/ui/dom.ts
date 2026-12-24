type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown> & { class?: string; on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }> };

/** Makes an element. `on` adds listeners; everything else becomes an attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'on') {
      for (const [event, listener] of Object.entries(value as object)) el.addEventListener(event, listener as EventListener);
    } else if (name === 'style') {
      el.style.cssText = String(value);
    } else {
      el.setAttribute(name, value === true ? '' : String(value));
    }
  }
  append(el, children);
  return el;
}

function append(el: HTMLElement, children: Child[]): void {
  for (const child of children) {
    if (Array.isArray(child)) append(el, child);
    else if (child !== null && child !== undefined && child !== false) el.append(typeof child === 'number' ? String(child) : child);
  }
}

/** Swaps an element's contents, keeping keyboard focus on the control with the same `data-key`. */
export function refill(el: HTMLElement, children: Child[], focusKey?: string): void {
  const active = document.activeElement;
  const key = focusKey ?? (active instanceof HTMLElement && el.contains(active) ? active.dataset.key : undefined);
  el.replaceChildren();
  append(el, children);
  if (key) el.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
}

/** Tells screen reader users about a change they cannot see. */
export function announce(message: string): void {
  const el = document.getElementById('announcer');
  if (el) el.textContent = message;
}

export const money = (amount: number) => `${amount < 0 ? '-' : ''}£${Math.abs(amount).toLocaleString('en-GB')}`;
export const points = (amount: number) => amount.toLocaleString('en-GB');
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
