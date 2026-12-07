"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  createScrollAnimator,
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "@/lib/marketing-scroll";

// Progressive enhancement: content stays visible with JavaScript disabled.
export function MarketingReveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!element || preference.matches || !("IntersectionObserver" in window))
      return;

    if (supportsNativeScrollMotion()) {
      const motion = createScrollAnimator(element);
      motion.animate(
        element,
        [
          { transform: "translateY(18px)", opacity: 0.7 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        { rangeEnd: "entry 80%" },
      );
      const mobile = window.matchMedia(NATIVE_SCROLL_QUERY);
      const cancel = () => motion.revert();
      preference.addEventListener("change", cancel);
      mobile.addEventListener("change", cancel);
      return () => {
        motion.revert();
        preference.removeEventListener("change", cancel);
        mobile.removeEventListener("change", cancel);
      };
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          element.dataset.reveal = "visible";
          observer.disconnect();
        } else if (
          entry.boundingClientRect.top >=
          (entry.rootBounds?.bottom ?? window.innerHeight)
        ) {
          element.dataset.reveal = "pending";
        }
      },
      { threshold: 0.08 },
    );

    // The observer supplies layout bounds; content already in view stays visible.
    observer.observe(element);

    const show = () => {
      if (preference.matches) {
        element.dataset.reveal = "visible";
        observer.disconnect();
      }
    };
    preference.addEventListener("change", show);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", show);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-[opacity,transform] duration-500 ease-out data-[reveal=pending]:translate-y-[18px] data-[reveal=pending]:opacity-0 motion-reduce:transition-none motion-reduce:data-[reveal=pending]:translate-y-0 motion-reduce:data-[reveal=pending]:opacity-100 ${className}`}
    >
      {children}
    </div>
  );
}
