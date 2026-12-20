// The clock a page and the page that frames it share is the computer's, in milliseconds. These turn a
// time on it into a time on this page's audio clock and back, counting the delay between placing a
// sound and hearing it. From Discobot's docs/guest-example.html.

export const wallNow = () => performance.timeOrigin + performance.now();

export function ctxAtWall(context: AudioContext, wall: number): number {
  const stamp = context.getOutputTimestamp?.();
  if (stamp?.performanceTime && stamp.contextTime) return stamp.contextTime + (wall - (performance.timeOrigin + stamp.performanceTime)) / 1000;
  return context.currentTime + (wall - wallNow()) / 1000;
}
export function wallAtCtx(context: AudioContext, time: number): number {
  const stamp = context.getOutputTimestamp?.();
  if (stamp?.performanceTime && stamp.contextTime) return performance.timeOrigin + stamp.performanceTime + (time - stamp.contextTime) * 1000;
  return wallNow() + (time - context.currentTime) * 1000;
}
