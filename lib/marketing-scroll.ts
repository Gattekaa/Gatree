export function getScrollScrub(duration: number): number | true {
  // Touch progress must render on the scroll update, without a catch-up tween.
  return typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
    ? true
    : duration;
}
