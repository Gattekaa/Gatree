export function isIOSScrollDevice(
  device: Pick<Navigator, "userAgent" | "maxTouchPoints">,
) {
  // iPadOS can identify itself as a Mac when requesting the desktop website.
  return (
    /iPad|iPhone|iPod/.test(device.userAgent) ||
    (/Macintosh/.test(device.userAgent) && device.maxTouchPoints > 1)
  );
}

export function getScrollScrub(duration: number): number | true {
  // Touch progress must render on the scroll update, without a catch-up tween.
  return typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
    ? true
    : duration;
}
