// What the modules' screens are drawn with. Functions of a canvas only, so this file can be
// bundled with the sound code, which never calls them.
export const AMBER = '#ffb000', WHITE = '#f1f1ee', DIM = '#5b5038', GREY = '#2c2f32', GLOW = '#ffb00038';

type C = CanvasRenderingContext2D;

// f takes 0 to 1 across the screen and gives -1 (bottom) to 1 (top).
export function line(c: C, w: number, h: number, f: (x: number) => number, colour = AMBER, width = 2.5): void {
  c.strokeStyle = colour; c.lineJoin = 'round';
  c.beginPath();
  for (let x = 0; x <= w; x += 2) {
    const y = h / 2 - Math.max(-1, Math.min(1, f(x / w))) * (h / 2 - 6);
    if (x) c.lineTo(x, y); else c.moveTo(x, y);
  }
  // A wide faint stroke under the line is its glow, and costs far less than a blur.
  c.save(); c.globalAlpha = 0.16; c.lineWidth = width * 3.6; c.stroke(); c.restore();
  c.lineWidth = width; c.stroke();
}
export function dot(c: C, x: number, y: number, r: number, colour = AMBER): void {
  c.fillStyle = colour; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
}
// Bars side by side, each 0 to 1 high.
export function bars(c: C, w: number, h: number, heights: number[], colour: (index: number) => string): void {
  const each = (w - 16) / heights.length;
  heights.forEach((height, index) => {
    const tall = Math.max(3, height * (h - 20));
    c.fillStyle = colour(index); c.fillRect(8 + index * each, h - 8 - tall, Math.max(2, each - 5), tall);
  });
}
// Numbers as a line from left to right, `scale` volts to the edge.
export function trace(c: C, w: number, h: number, values: ArrayLike<number>, scale = 5.5, colour = AMBER): void {
  const last = values.length - 1;
  line(c, w, h, x => (last < 1 ? 0 : values[Math.round(x * last)] / scale), colour);
}
export function words(c: C, w: number, h: number, text: string, size = 17): void {
  c.fillStyle = AMBER; c.font = `600 ${size}px 'Barlow Condensed', sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const lines: string[] = [''];
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (c.measureText(next).width > w - 20 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
  }
  lines.forEach((row, index) => c.fillText(row, 10, h / 2 + (index - (lines.length - 1) / 2) * size * 1.2));
}
// A lamp that is lit by a gate.
export const lamp = (c: C, x: number, y: number, on: boolean, r = 6) => dot(c, x, y, r, on ? AMBER : DIM);
