"use client";

import { isIOSScrollDevice } from "@/lib/marketing-scroll";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function MarketingScrollRuntime() {
  useGSAP(() => {
    if (!isIOSScrollDevice(navigator)) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", (context) => {
      let stop: (() => void) | undefined;
      const sync = () => {
        // Radix locks document scrolling while a select or dialog is open.
        if (document.body.hasAttribute("data-scroll-locked")) {
          stop?.();
          stop = undefined;
          return;
        }
        // The normalizer is global: never replace another scroll owner's instance.
        if (stop || ScrollTrigger.normalizeScroll()) return;
        const originals = [document.documentElement, document.body].map(
          (element) => ({
            element,
            properties: ["touch-action", "scroll-behavior"].map((property) => ({
              property,
              value: element.style.getPropertyValue(property),
              priority: element.style.getPropertyPriority(property),
            })),
          }),
        );

        let normalizer: ReturnType<typeof ScrollTrigger.normalizeScroll>;
        // Reverting the momentum tween would write its old scroll position.
        // Keep it outside automatic reversion and stop it explicitly on cleanup.
        context.ignore(() => {
          normalizer = ScrollTrigger.normalizeScroll({
            type: "touch",
            allowNestedScroll: true,
            lockAxis: true,
          });
        });

        stop = () => {
          if (!normalizer) return;
          gsap.killTweensOf(normalizer);
          if (ScrollTrigger.normalizeScroll() !== normalizer) return;
          ScrollTrigger.normalizeScroll(false);
          originals.forEach(({ element, properties }) => {
            properties.forEach(({ property, value, priority }) => {
              if (value) element.style.setProperty(property, value, priority);
              else element.style.removeProperty(property);
            });
          });
        };
      };

      sync();
      const observer = new MutationObserver(sync);
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-scroll-locked"],
      });
      return () => {
        observer.disconnect();
        stop?.();
      };
    });

    return () => media.revert();
  });

  return null;
}
