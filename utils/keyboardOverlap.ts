/** How much of the bottom of the window the keyboard covers. */
export function keyboardOverlap(
  keyboard: { screenY: number; height: number } | undefined,
  windowHeight: number
): number {
  if (!keyboard || keyboard.height === 0) return 0;
  // With Prefer Cross-Fade Transitions on, iOS can leave out where the keyboard is.
  if (keyboard.screenY === 0) return keyboard.height;
  // Not simply its height: with a real keyboard attached, most of it is off screen.
  return Math.max(windowHeight - keyboard.screenY, 0);
}
