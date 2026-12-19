const GAP = 10;

// Puts a box next to what it is about, never over it: above or below, or to one side if asked.
export function place(box: HTMLElement, target: Element, beside: boolean): void {
  const a = target.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, W = window.innerWidth, H = window.innerHeight;
  const fit = (value: number, size: number, room: number) => Math.max(8, Math.min(value, room - size - 8));
  let left = fit(a.x + a.width / 2 - w / 2, w, W), top = a.y - h - GAP;
  if (beside && a.right + GAP + w < W) { left = a.right + GAP; top = fit(a.y, h, H); }
  else if (beside && a.x - GAP - w > 0) { left = a.x - GAP - w; top = fit(a.y, h, H); }
  else if (top < 8) top = fit(a.bottom + GAP, h, H);
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}
