"use client";

import { PreviewContent } from "@/components/editor/preview/preview-content";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import {
  createScrollAnimator,
  getScrollScrub,
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "@/lib/marketing-scroll";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CinematicField } from "./cinematic-field";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function HeroStage({
  content,
  persona,
  exampleLabel,
  cta,
  localePath,
}: {
  content: Dictionary["marketing"]["campaign"]["hero"];
  persona: Dictionary["marketing"]["campaign"]["audience"]["items"][number];
  exampleLabel: string;
  cta: string;
  localePath: string;
}) {
  const root = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const introPlayed = useRef(false);
  const [resizeRevision, setResizeRevision] = useState(0);
  const [showField, setShowField] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let frame = 0;
    const activate = () => {
      setShowField(true);
      element.removeEventListener("gatree:scene-progress", onProgress);
      window.cancelAnimationFrame(frame);
    };
    const onProgress = (event: Event) => {
      const progress = (event as CustomEvent<number>).detail;
      if (typeof progress === "number" && progress > 0) activate();
    };
    element.addEventListener("gatree:scene-progress", onProgress);
    // A restored scroll position may publish before this passive effect subscribes.
    frame = window.requestAnimationFrame(() => {
      if (Number(element.dataset.sceneProgress) > 0) activate();
    });
    return () => {
      element.removeEventListener("gatree:scene-progress", onProgress);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    let timer = 0;
    let previousWidth = window.innerWidth;
    const scheduleRebuild = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => setResizeRevision((value) => value + 1),
        120,
      );
    };
    const onResize = () => {
      const width = window.innerWidth;
      const widthChanged = width !== previousWidth;
      previousWidth = width;
      // URL-bar height changes must not tear down an active mobile scroll scene.
      if (width < 1024 && !widthChanged) return;
      scheduleRebuild();
    };
    const orientation = window.screen.orientation;
    const onOrientationChange = () => {
      previousWidth = window.innerWidth;
      scheduleRebuild();
    };
    window.addEventListener("resize", onResize);
    orientation?.addEventListener("change", onOrientationChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      orientation?.removeEventListener("change", onOrientationChange);
    };
  }, []);

  useGSAP(
    () => {
      const element = root.current;
      const stage = stageRef.current;
      const art = artRef.current;
      if (!element || !stage || !art) return;
      const media = gsap.matchMedia();
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          immersive: "(min-width: 1024px) and (min-height: 760px)",
          native: NATIVE_SCROLL_QUERY,
        },
        (context) => {
          if (!context.conditions?.motion) return;
          if (context.conditions.native && supportsNativeScrollMotion()) {
            element.dataset.nativeMotion = "true";
            const animator = createScrollAnimator(element);
            const range = { rangeStart: "exit 0%", rangeEnd: "exit 100%" };
            const animate = (
              selector: string,
              transform: string,
              opacity = 1,
            ) => {
              animator.animate(
                element.querySelector(selector),
                [
                  { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 },
                  { transform, opacity },
                ],
                range,
              );
            };
            animate(
              "[data-hero-line-depth='first']",
              "translate3d(-16px, -42px, 0)",
              0.7,
            );
            animate(
              "[data-hero-line-depth='second']",
              "translate3d(20px, -22px, 0)",
              0.8,
            );
            animate("[data-hero-copy-depth]", "translate3d(0, -12px, 0)", 0.85);
            animate("[data-hero-arch]", "translate3d(0, -16px, 0) scale(1.14)");
            animate(
              "[data-hero-portrait-depth]",
              "translate3d(14px, -36px, 0) scale(1.03)",
            );
            animate(
              "[data-hero-profile-depth]",
              "translate3d(38px, -48px, 0) rotate(6deg) scale(1.04)",
            );
            animator.animate(
              element.querySelector("[data-hero-field]"),
              [{ opacity: 0 }, { opacity: 0.35 }],
              range,
            );
            animator.animate(
              element.querySelector("[data-hero-glow]"),
              [
                { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 },
                {
                  transform: "translate3d(-45px, 28px, 0) scale(1.2)",
                  opacity: 0.65,
                },
              ],
              range,
            );
            // One mount only; the compositor owns all subsequent scroll sampling.
            const mountField = window.requestAnimationFrame(() =>
              setShowField(true),
            );
            return () => {
              window.cancelAnimationFrame(mountField);
              animator.revert();
              delete element.dataset.nativeMotion;
            };
          }
          const publishProgress = (progress: number) => {
            stage.dataset.heroSceneProgress = progress.toFixed(3);
            element.dataset.sceneProgress = progress.toFixed(3);
            element.dispatchEvent(
              new CustomEvent("gatree:scene-progress", { detail: progress }),
            );
          };
          if (context.conditions?.immersive && !introPlayed.current) {
            introPlayed.current = true;
            const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
            intro
              .from("[data-hero-line]", {
                y: 46,
                duration: 0.9,
                stagger: 0.13,
              })
              .from(
                "[data-hero-copy]",
                { y: 20, duration: 0.7, stagger: 0.1 },
                "-=0.5",
              )
              .from(
                "[data-hero-profile]",
                { y: 65, rotation: -12, duration: 1.1 },
                0.4,
              );
          }

          if (context.conditions?.immersive) {
            element.dataset.pinned = "true";
            const phone = element.querySelector<HTMLElement>(
              "[data-hero-profile-depth]",
            );
            if (!phone) return;
            // Recompute opening coordinates on refresh so desktop resizes keep
            // the same camera path. Entrances still own separate inner wrappers.
            const openingPhoneHeight = phone.clientHeight;
            const openingWidth = () => Math.min(560, stage.clientWidth * 0.46);
            const openingHeight = () => Math.min(780, window.innerHeight - 160);
            gsap.set(art, { right: "auto", maxWidth: "none" });
            gsap.set(phone, { bottom: "auto" });
            const scene = gsap.timeline({
              defaults: { ease: "power2.inOut" },
              scrollTrigger: {
                trigger: stage,
                start: "top 88px",
                end: () => `+=${window.innerHeight * 1.15}`,
                pin: stage,
                // The outer wrapper reserves this scroll distance in SSR CSS.
                pinSpacing: false,
                scrub: getScrollScrub(0.5),
                invalidateOnRefresh: true,
                onRefresh: (self) =>
                  publishProgress(self.animation?.progress() ?? 0),
              },
            });
            scene
              .to(
                "[data-hero-line-depth='first']",
                { xPercent: -70, y: -95, autoAlpha: 0, duration: 0.38 },
                0,
              )
              .to(
                "[data-hero-line-depth='second']",
                { xPercent: 55, y: 75, autoAlpha: 0, duration: 0.38 },
                0.04,
              )
              .to(
                "[data-hero-copy-depth]",
                { y: -45, autoAlpha: 0, duration: 0.28 },
                0,
              )
              .fromTo(
                art,
                {
                  left: () => stage.clientWidth + 12 - openingWidth(),
                  top: -28,
                  width: openingWidth,
                  height: openingHeight,
                },
                {
                  left: 0,
                  top: 0,
                  width: () => stage.clientWidth,
                  height: () => stage.clientHeight,
                  duration: 0.3,
                },
                0.12,
              )
              .fromTo(
                "[data-hero-arch]",
                {
                  left: () => openingWidth() * 0.09,
                  right: () => openingWidth() * 0.09,
                  top: () => openingHeight() * 0.08,
                  bottom: 0,
                  borderRadius: "9999px 9999px 36px 36px",
                  backgroundColor: "rgba(240,207,86,0.1)",
                },
                {
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  borderRadius: "32px",
                  backgroundColor: "#191b17",
                  duration: 0.28,
                },
                0.14,
              )
              .to(
                "[data-hero-glow]",
                { scale: 1.2, opacity: 0, duration: 0.3 },
                0.12,
              )
              .fromTo(
                "[data-hero-portrait-depth]",
                {
                  left: () => openingWidth() * 0.12,
                  right: 0,
                  y: 0,
                  autoAlpha: 1,
                },
                {
                  left: 0,
                  right: 0,
                  y: -15,
                  duration: 0.27,
                },
                0.15,
              )
              .to(
                "[data-hero-portrait-depth]",
                { autoAlpha: 0, duration: 0.12 },
                0.3,
              )
              .fromTo(
                phone,
                {
                  left: -28,
                  top: () =>
                    Math.min(openingHeight(), 620) - openingPhoneHeight - 32,
                  width: 220,
                  yPercent: 0,
                  rotation: 0,
                },
                {
                  left: () => stage.clientWidth * 0.7 - 180,
                  top: () => stage.clientHeight / 2,
                  yPercent: -50,
                  width: 360,
                  rotation: 6,
                  duration: 0.42,
                },
                0.17,
              )
              .to("[data-hero-field]", { opacity: 0.22, duration: 0.18 }, 0.42)
              .set("[data-hero-final-pitch]", { autoAlpha: 1 }, 0.43)
              .fromTo(
                "[data-hero-final-pitch]",
                { y: 18 },
                { y: 0, duration: 0.12, ease: "power2.out" },
                0.43,
              )
              .to({}, { duration: 0.4 });
            scene.eventCallback("onUpdate", () =>
              publishProgress(scene.progress()),
            );
            publishProgress(scene.progress());
          } else {
            const text = gsap.timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: element,
                start: "top top",
                end: "top -45%",
                scrub: getScrollScrub(0.6),
                invalidateOnRefresh: true,
              },
            });
            text
              .to(
                "[data-hero-line-depth='first']",
                { x: -16, y: -42, opacity: 0.7 },
                0,
              )
              .to(
                "[data-hero-line-depth='second']",
                { x: 20, y: -22, opacity: 0.8 },
                0,
              )
              .to("[data-hero-copy-depth]", { y: -12, opacity: 0.85 }, 0);
            const movement = gsap.timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: art,
                // An above-fold portrait must keep its SSR pose until actual scroll.
                start: "clamp(top 80%)",
                end: "bottom 10%",
                scrub: getScrollScrub(0.6),
                invalidateOnRefresh: true,
                onRefresh: (self) =>
                  publishProgress(self.animation?.progress() ?? 0),
              },
            });
            movement
              .to("[data-hero-field]", { opacity: 0.35 }, 0)
              .to(
                "[data-hero-arch]",
                { scale: 1.14, y: -16, borderRadius: "100px 100px 36px 36px" },
                0,
              )
              .to(
                "[data-hero-portrait-depth]",
                { x: 14, y: -36, scale: 1.03 },
                0,
              )
              .to(
                "[data-hero-profile-depth]",
                { x: 38, y: -48, rotation: 6, scale: 1.04 },
                0,
              )
              .to(
                "[data-hero-glow]",
                { x: -45, y: 28, scale: 1.2, opacity: 0.65 },
                0,
              );
            movement.eventCallback("onUpdate", () =>
              publishProgress(movement.progress()),
            );
            publishProgress(movement.progress());
          }
          return () => {
            delete element.dataset.pinned;
            stage.dataset.heroSceneProgress = "0";
            element.dataset.sceneProgress = "0";
          };
        },
      );
      return () => media.revert();
    },
    { scope: root, dependencies: [resizeRevision], revertOnUpdate: true },
  );

  return (
    <section
      ref={root}
      className="group/hero relative isolate overflow-x-clip px-5 pt-10 pb-16 sm:px-8 lg:min-h-[min(738px,calc(100dvh-68px))] lg:px-10 lg:pt-16 lg:pb-6 [@media(max-height:740px)]:lg:pt-10"
    >
      <div
        data-hero-scroll-space
        className="relative mx-auto max-w-[1280px] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:pb-[115dvh]"
      >
        <div
          ref={stageRef}
          data-hero-stage
          data-hero-scene-progress="0"
          className="bg-marketing-bg relative w-full [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:h-[min(650px,calc(100dvh-156px))]"
        >
          <div className="relative z-10 lg:max-w-[70%]">
            <h1 className="max-w-5xl text-[clamp(3.3rem,8.7vw,8rem)] leading-[0.98] font-semibold tracking-[-0.065em] [@media(max-height:740px)]:lg:text-[clamp(3.3rem,7.5vw,6.25rem)]">
              <span data-hero-line-depth="first" className="block">
                <span data-hero-line className="inline-block">
                  {content.line1}
                </span>
              </span>
              <span
                data-hero-line-depth="second"
                className="text-marketing-accent-text block"
              >
                <span data-hero-line className="inline-block">
                  {content.line2}
                </span>
              </span>
            </h1>
            <div data-hero-copy-depth>
              <p
                data-hero-copy
                className="text-marketing-muted mt-7 max-w-[420px] text-base leading-[1.7] text-pretty sm:text-lg lg:mt-9"
              >
                {content.subtitle}
              </p>
              <div
                data-hero-copy
                className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-5 lg:mt-10"
              >
                <Link
                  href={`${localePath}/login`}
                  className="group bg-marketing-accent text-marketing-accent-ink inline-flex min-h-14 items-center justify-center gap-4 rounded-full px-7 py-4 text-sm font-semibold whitespace-nowrap transition-transform duration-200 hover:-translate-y-1 active:translate-y-0 motion-reduce:transform-none"
                >
                  {cta}
                  <ArrowUpRight
                    size={20}
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:rotate-45 motion-reduce:transition-none"
                  />
                </Link>
                <Link
                  href="#produto"
                  className="group text-marketing-ink inline-flex min-h-11 items-center gap-3 text-sm font-medium"
                >
                  {content.secondary}
                  <ArrowRight
                    size={18}
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                  />
                </Link>
              </div>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-y-0 left-[5%] z-30 hidden w-[42%] max-w-[500px] items-center group-data-[pinned=true]/hero:flex">
            <div
              data-hero-final-pitch
              className="pointer-events-auto invisible w-full text-[#f1f3ec] opacity-0"
            >
              <h2 className="text-[clamp(3rem,4.45vw,4rem)] leading-[1.08] font-semibold tracking-[-.055em] text-balance">
                {content.sceneTitle}
              </h2>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-pretty text-white/70">
                {content.subtitle}
              </p>
              <Link
                href={`${localePath}/login`}
                className="group bg-marketing-accent text-marketing-accent-ink focus-visible:outline-marketing-accent mt-8 inline-flex min-h-14 items-center justify-center gap-4 rounded-full px-7 py-4 text-sm font-semibold whitespace-nowrap transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 active:translate-y-0 motion-reduce:transform-none"
              >
                {cta}
                <ArrowUpRight size={20} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div
            ref={artRef}
            data-hero-art
            className="relative mx-auto mt-12 h-[460px] w-full max-w-[560px] sm:h-[570px] lg:absolute lg:-top-7 lg:-right-3 lg:mt-0 lg:h-[min(620px,calc(100dvh-160px))] lg:w-[46%] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:h-[min(780px,calc(100dvh-160px))]"
          >
            <div
              data-hero-glow
              className="bg-marketing-accent/10 pointer-events-none absolute inset-x-[8%] top-[12%] bottom-[10%] rounded-full blur-[60px]"
              aria-hidden="true"
            />
            <div
              data-hero-arch
              className="bg-marketing-accent/10 pointer-events-none absolute inset-x-[9%] top-[8%] bottom-0 rounded-t-full rounded-b-[36px]"
              aria-hidden="true"
            />
            <div
              data-hero-field
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-[32px] opacity-0 motion-reduce:hidden"
            >
              {showField && (
                <CinematicField variant="portal" className="absolute inset-0" />
              )}
            </div>
            <div
              data-hero-portrait-depth
              className="absolute inset-y-0 right-0 left-[12%]"
            >
              <div
                data-hero-portrait
                className="absolute inset-0 overflow-hidden rounded-[36px]"
              >
                <Image
                  src="/marketing/creator-cutout.png"
                  alt={content.portraitAlt}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="(min-width: 1024px) min(493px, calc(40.48vw - 32.4px), calc(66.667dvh - 106.667px)), (min-width: 640px) 380px, min(307px, calc(88vw - 35.2px))"
                  className="object-contain object-bottom"
                />
              </div>
            </div>
            <div
              data-hero-profile-depth
              className="absolute bottom-4 left-0 w-[190px] sm:bottom-8 sm:w-[220px] lg:-left-7 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:bottom-[clamp(32px,calc(100dvh-748px),192px)]"
            >
              <figure
                data-hero-profile
                className="-rotate-6 overflow-hidden rounded-[24px] border border-white/15 bg-[#191a17] text-[#f3f4ed] shadow-[0_24px_70px_#11121050]"
              >
                <figcaption className="border-b border-white/10 px-3 py-2 text-center font-mono text-[10px] text-white/65">
                  {exampleLabel}
                </figcaption>
                <PreviewContent
                  tree={{
                    title: persona.profileName,
                    description: persona.bio,
                    avatar: null,
                    linkStyle: {
                      variant: "filled",
                      radius: "pill",
                      bgColor: "#f0cf56",
                      textColor: "#171714",
                      shadowColor: "#171714",
                    },
                  }}
                  mockLinks={persona.links}
                  size="sm"
                  presentation="marketing"
                />
              </figure>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
