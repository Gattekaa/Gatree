import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createScrollAnimator,
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "./marketing-scroll";

function withBrowser(browser: unknown, check: () => void) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: browser,
  });
  try {
    check();
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

test("native scroll motion is disabled during server rendering", () => {
  withBrowser(undefined, () =>
    assert.equal(supportsNativeScrollMotion(), false),
  );
});

test("native scroll motion requires a mobile pointer and both browser APIs", () => {
  for (const [mobile, constructor, cssSupport, expected] of [
    [true, true, true, true],
    [false, true, true, false],
    [true, false, true, false],
    [true, true, false, false],
  ]) {
    withBrowser(
      {
        matchMedia: (query: string) => ({
          matches: query === NATIVE_SCROLL_QUERY && mobile,
        }),
        ViewTimeline: constructor ? class {} : undefined,
        CSS: { supports: () => cssSupport },
      },
      () => assert.equal(supportsNativeScrollMotion(), expected),
    );
  }
});

test("scroll animations share their native timeline, use automatic duration, and cancel on cleanup", () => {
  const subject = {} as Element;
  const calls: Record<string, unknown>[] = [];
  let canceled = 0;
  class Timeline {
    constructor(public options: { subject: Element; axis: string }) {}
  }
  const target = {
    animate(_frames: Keyframe[], options: Record<string, unknown>) {
      calls.push(options);
      return {
        cancel() {
          canceled++;
        },
      };
    },
  } as unknown as Element;

  withBrowser({ ViewTimeline: Timeline }, () => {
    const motion = createScrollAnimator(subject);
    motion.animate(target, [{ opacity: 0.8 }, { opacity: 1 }]);
    motion.animate(
      target,
      [{ transform: "translateY(10px)" }, { transform: "none" }],
      { rangeEnd: "entry 80%" },
    );
    motion.animate(null, [{ opacity: 1 }]);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].timeline, calls[1].timeline);
    assert.equal((calls[0].timeline as Timeline).options.subject, subject);
    assert.equal((calls[0].timeline as Timeline).options.axis, "block");
    assert.equal(calls[0].rangeStart, "entry 0%");
    assert.equal(calls[1].rangeEnd, "entry 80%");
    assert.equal(calls[0].fill, "both");
    assert.equal("duration" in calls[0], false);
    motion.revert();
    assert.equal(canceled, 2);
    motion.revert();
    assert.equal(canceled, 2);
  });
});
