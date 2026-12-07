"use client";

import { useEffect, useState, type RefObject } from "react";
import {
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "@/lib/marketing-scroll";

// Activate nonessential work once, before it enters view, without measuring layout.
export function useNearViewport<T extends Element>(
  target: RefObject<T | null>,
  rootMargin = "600px 0px",
) {
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (!element) return;

    // Native scroll timelines must be ready before the touch gesture reaches
    // a section; iOS may defer IntersectionObserver notifications while panning.
    if (
      supportsNativeScrollMotion() ||
      typeof IntersectionObserver === "undefined"
    ) {
      const frame = window.requestAnimationFrame(() => setNearViewport(true));
      return () => window.cancelAnimationFrame(frame);
    }

    const mobile = window.matchMedia(NATIVE_SCROLL_QUERY);
    let frame = 0;
    const prewarmNativeMotion = () => {
      if (!supportsNativeScrollMotion()) return;
      observer.disconnect();
      mobile.removeEventListener("change", prewarmNativeMotion);
      frame = window.requestAnimationFrame(() => setNearViewport(true));
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNearViewport(true);
        observer.disconnect();
        mobile.removeEventListener("change", prewarmNativeMotion);
      },
      { rootMargin, threshold: 0 },
    );

    observer.observe(element);
    mobile.addEventListener("change", prewarmNativeMotion);
    return () => {
      observer.disconnect();
      mobile.removeEventListener("change", prewarmNativeMotion);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [target, rootMargin]);

  return nearViewport;
}
