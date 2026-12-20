// What the pictures on the modules' faces are made of. Only strings of SVG, so it can be bundled with
// the sound code, which never looks at them.

const round = (n: number) => Math.round(n * 10) / 10;
// The place `r` away from a point, at so many degrees clockwise from the top.
export const around = (x: number, y: number, r: number, degrees: number): [number, number] => {
  const angle = (degrees - 90) * Math.PI / 180;
  return [round(x + r * Math.cos(angle)), round(y + r * Math.sin(angle))];
};
export const ray = (a: [number, number], b: [number, number], colour: string, width = 1, opacity = 1) =>
  `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${colour}" stroke-width="${width}" opacity="${opacity}"/>`;
export const disc = (x: number, y: number, r: number, colour: string, opacity = 1) => `<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="${colour}" opacity="${opacity}"/>`;
export const ring = (x: number, y: number, r: number, colour: string, width = 1.4, opacity = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${colour}" stroke-width="${width}" opacity="${opacity}"/>`;
// The line f draws from one x to another.
export function curve(f: (x: number) => number, from: number, to: number, step = 2): string {
  let path = '';
  for (let x = from; x <= to; x += step) path += `${path ? 'L' : 'M'}${round(x)} ${round(f(x))}`;
  return path;
}
export const stroke = (path: string, colour: string, width = 2, opacity = 1) => `<path d="${path}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round" opacity="${opacity}"/>`;
// Everything under a line, down to the bottom of the panel.
export const under = (path: string, wide: number, colour: string) => `<path d="${path}L${wide} 368L0 368Z" fill="${colour}"/>`;
// The middle of one of the places in a row of jacks.
export const column = (wide: number, many: number, at: number) => 8 + (wide - 16) / many * (at + 0.5);
