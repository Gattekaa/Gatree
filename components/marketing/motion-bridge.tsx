"use client";

import {
  createScrollAnimator,
  getScrollScrub,
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "@/lib/marketing-scroll";
import { useNearViewport } from "@/hooks/use-near-viewport";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function MotionBridge({ words }: { words: string[] }) {
  const root = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const nearViewport = useNearViewport(root);

  useGSAP(
    () => {
      const element = root.current;
      const stage = stageRef.current;
      if (!nearViewport || !element || !stage) return;
      const media = gsap.matchMedia(element);
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          desktop: "(min-width: 1024px) and (min-height: 680px)",
          native: NATIVE_SCROLL_QUERY,
        },
        (context) => {
          if (!context.conditions?.motion) return;
          if (supportsNativeScrollMotion()) {
            // The outer section's timeline follows the page, not the clipped stage.
            const animator = createScrollAnimator(element);
            element
              .querySelectorAll<HTMLElement>("[data-bridge-word]")
              .forEach((row, index) => {
                animator.animate(row, [
                  {
                    transform: `translate3d(${index % 2 ? 22 : -22}%,0,0) scale(${index === 1 ? 0.8 : 0.95})`,
                  },
                  {
                    transform: `translate3d(0,0,0) scale(${index === 1 ? 1.08 : 1})`,
                  },
                ]);
              });
            return () => animator.revert();
          }
          const rows = gsap.utils.toArray<HTMLElement>(
            "[data-bridge-word]",
            element,
          );
          if (context.conditions.desktop) {
            element.dataset.immersive = "true";
            const trajectory = gsap.timeline({
              scrollTrigger: {
                trigger: stage,
                start: "top 96px",
                end: () => `+=${window.innerHeight * 0.75}`,
                pin: stage,
                pinSpacing: false,
                scrub: getScrollScrub(0.45),
                invalidateOnRefresh: true,
              },
            });
            rows.forEach((row, index) => {
              trajectory.fromTo(
                row,
                {
                  xPercent: index === 1 ? 24 : index === 0 ? -30 : 32,
                  y: index === 0 ? -30 : index === 2 ? 30 : 0,
                  scale: index === 1 ? 0.82 : 1.05,
                },
                {
                  xPercent: 0,
                  y: 0,
                  scale: 1,
                  duration: 0.4,
                  ease: "power2.out",
                },
                0,
              );
            });
            trajectory.to(
              rows[1],
              { scale: 1.08, duration: 0.28, ease: "power2.inOut" },
              0.38,
            );
            trajectory.to(
              rows[0],
              { y: -18, xPercent: -5, duration: 0.28, ease: "none" },
              0.38,
            );
            trajectory.to(
              rows[2],
              { y: 18, xPercent: 5, duration: 0.28, ease: "none" },
              0.38,
            );
            return () => {
              delete element.dataset.immersive;
            };
          }
          rows.forEach((row, index) => {
            gsap.fromTo(
              row,
              {
                xPercent: index % 2 ? 22 : -22,
                scale: index === 1 ? 0.8 : 0.95,
              },
              {
                xPercent: 0,
                scale: index === 1 ? 1.08 : 1,
                ease: "none",
                scrollTrigger: {
                  trigger: element,
                  start: "top 90%",
                  end: "center 40%",
                  scrub: getScrollScrub(0.55),
                  invalidateOnRefresh: true,
                },
              },
            );
          });
        },
      );
      return () => media.revert();
    },
    { scope: root, dependencies: [words, nearViewport], revertOnUpdate: true },
  );

  return (
    <section
      ref={root}
      aria-label={words.join(" ")}
      className="group/bridge relative [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:pb-[75vh]"
    >
      {/* Reserve the former pin spacing before hydration so setup cannot move later sections. */}
      <div
        ref={stageRef}
        data-motion-bridge-stage
        className="border-marketing-border bg-marketing-accent-ink relative isolate overflow-hidden border-y px-5 py-20 sm:py-24 [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:flex [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:h-[calc(100dvh-110px)] [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:items-center [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:justify-center [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:py-0"
      >
        <div
          aria-hidden="true"
          className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col items-center gap-3"
        >
          {words.map((word, index) => (
            <div
              key={word}
              data-bridge-word
              className={`w-max text-[clamp(3rem,14vw,12rem)] leading-[.98] font-semibold tracking-[-.065em] whitespace-nowrap uppercase [@media(min-width:1024px)_and_(min-height:680px)_and_(prefers-reduced-motion:no-preference)]:text-[min(13vw,20dvh,190px)] ${index === 1 ? "text-marketing-accent" : "text-marketing-accent-ink [text-shadow:1px_0_#e9ecd9,-1px_0_#e9ecd9,0_1px_#e9ecd9,0_-1px_#e9ecd9]"}`}
            >
              {word}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
