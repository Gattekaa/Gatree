"use client";

import { useEffect, useState, type RefObject } from "react";

// Activate nonessential work once, before it enters view, without measuring layout.
export function useNearViewport<T extends Element>(
  target: RefObject<T | null>,
  rootMargin = "600px 0px",
) {
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (!element) return;

    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => setNearViewport(true));
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNearViewport(true);
        observer.disconnect();
      },
      { rootMargin, threshold: 0 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [target, rootMargin]);

  return nearViewport;
}
