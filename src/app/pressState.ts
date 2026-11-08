/**
 * Which control a finger is on (iOS 26 Liquid Glass responds to touch: a glass
 * control swells like a droplet and lights up where it is touched; Apple HIG ▸
 * Materials). iOS's web view applies `:active` only to pages that listen for
 * touches, and ends it at once on a quick tap, so the pressed state is kept
 * here instead: the button under the finger gets `data-pressed`, and
 * `--press-x` / `--press-y` say where on it the finger is. The look is CSS's
 * (features/shell/phone.css); this module only reports the press.
 */

/** A quick tap still shows its response this long (ms), as iOS's controls do. */
export const MIN_PRESS_MS = 140;

const PRESSABLE = 'button:not(:disabled), .lib-filter__field';

export function bindPressState(root: Document = document): () => void {
  let pressed: HTMLElement | null = null;
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = (el: HTMLElement): void => {
    el.removeAttribute('data-pressed');
  };

  const release = (immediately: boolean): void => {
    const el = pressed;
    if (!el) return;
    pressed = null;
    const wait = immediately ? 0 : Math.max(0, MIN_PRESS_MS - (Date.now() - since));
    if (wait === 0) clear(el);
    else timer = setTimeout(() => clear(el), wait);
  };

  const onDown = (e: PointerEvent): void => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>(PRESSABLE) : null;
    if (!el) return;
    if (pressed) release(true);
    if (timer) clearTimeout(timer);
    const box = el.getBoundingClientRect();
    el.style.setProperty('--press-x', `${Math.round(e.clientX - box.left)}px`);
    el.style.setProperty('--press-y', `${Math.round(e.clientY - box.top)}px`);
    el.setAttribute('data-pressed', '');
    pressed = el;
    since = Date.now();
  };

  const onUp = (): void => release(false);
  // A touch that becomes a scroll, or leaves the window, lets go at once.
  const onCancel = (): void => release(true);

  root.addEventListener('pointerdown', onDown, true);
  root.addEventListener('pointerup', onUp, true);
  root.addEventListener('pointercancel', onCancel, true);
  return () => {
    if (timer) clearTimeout(timer);
    if (pressed) clear(pressed);
    pressed = null;
    root.removeEventListener('pointerdown', onDown, true);
    root.removeEventListener('pointerup', onUp, true);
    root.removeEventListener('pointercancel', onCancel, true);
  };
}
