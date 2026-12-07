export const NATIVE_SCROLL_QUERY = "(pointer: coarse) and (max-width: 1023px)";

type ViewTimelineConstructor = new (options: {
  subject: Element;
  axis: "block";
}) => AnimationTimeline;

function getViewTimeline() {
  return (window as unknown as { ViewTimeline?: ViewTimelineConstructor })
    .ViewTimeline;
}

export function supportsNativeScrollMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(NATIVE_SCROLL_QUERY).matches &&
    typeof getViewTimeline() === "function" &&
    typeof window.CSS?.supports === "function" &&
    window.CSS.supports("animation-timeline: view()")
  );
}

export function createScrollAnimator(subject: Element) {
  const ViewTimeline = getViewTimeline();
  if (!ViewTimeline) throw new Error("Native view timelines are unavailable");
  const timeline = new ViewTimeline({ subject, axis: "block" });
  const animations: Animation[] = [];

  return {
    animate(
      target: Element | null,
      frames: Keyframe[],
      options: {
        rangeStart?: string;
        rangeEnd?: string;
        easing?: string;
      } = {},
    ) {
      if (!target) return;
      // The browser samples this timeline during native scrolling. There is no
      // scroll listener, rAF loop, or fixed duration driving its progress.
      const timing = {
        timeline,
        fill: "both" as FillMode,
        easing: "linear",
        rangeStart: "entry 0%",
        rangeEnd: "entry 100%",
        ...options,
      };
      animations.push(target.animate(frames, timing));
    },
    revert() {
      animations.forEach((animation) => animation.cancel());
      animations.length = 0;
    },
  };
}

export function getScrollScrub(duration: number): number | true {
  // Touch progress must render on the scroll update, without a catch-up tween.
  return typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
    ? true
    : duration;
}
