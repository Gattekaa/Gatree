"use client";

import {
  getScrollScrub,
  createScrollAnimator,
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "@/lib/marketing-scroll";
import { useNearViewport } from "@/hooks/use-near-viewport";
import { PreviewContent } from "@/components/editor/preview/preview-content";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { cn } from "@/lib/utils";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import {
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

type AudienceContent = Dictionary["marketing"]["campaign"]["audience"];
type AudienceItem = AudienceContent["items"][number];

const AUDIENCE_IMMERSIVE_MEDIA =
  "(min-width: 1024px) and (min-height: 760px) and (prefers-reduced-motion: no-preference)";

const compositions = [
  {
    image: "/marketing/creator-cutout.png",
    position: "object-[70%_center]",
    surface: "bg-[#444b2b]",
    accent: "#f0cf56",
  },
  {
    image: "/marketing/studio-wide.png",
    position: "object-[35%_center]",
    surface: "bg-[#24241f]",
    accent: "#bcd19a",
  },
  {
    image: "/marketing/creator-cutout.png",
    position: "object-[70%_center]",
    surface: "bg-[#40332b]",
    accent: "#e5b9a0",
  },
  {
    image: "/marketing/studio-wide.png",
    position: "object-[75%_center]",
    surface: "bg-[#283532]",
    accent: "#b9d8d0",
  },
];

function AudienceDemo({
  item,
  index,
  label,
}: {
  item: AudienceItem;
  index: number;
  label: string;
}) {
  return (
    <figure
      data-audience-phone
      className="w-[252px] max-w-full shrink-0 self-center overflow-hidden rounded-[22px] border border-white/15 bg-[#191a17] shadow-[0_18px_45px_#0005] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:[&>div]:py-4 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:[&>div>div:first-child]:size-10 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:[&>div>div:nth-last-child(2)]:mt-4 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:[&>div>div:nth-last-child(2)]:gap-2 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:[&>div>div:nth-last-child(2)>div]:py-2 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:[&>div>div:last-child]:mt-4"
    >
      <figcaption className="border-b border-white/10 px-4 py-2 text-center text-[10px] font-medium text-white/60">
        {label}
      </figcaption>
      <PreviewContent
        tree={{
          title: item.profileName,
          description: item.bio,
          avatar: null,
          linkStyle: {
            variant: "filled",
            radius: "rounded",
            bgColor: compositions[index % compositions.length].accent,
            textColor: "#171714",
            shadowColor: "#171714",
          },
        }}
        mockLinks={item.links}
        presentation="marketing"
      />
    </figure>
  );
}

export function AudienceShowcase({ content }: { content: AudienceContent }) {
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const container = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scrollSpace = useRef<HTMLDivElement>(null);
  const nearViewport = useNearViewport(container);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const panelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const trigger = useRef<ScrollTrigger | null>(null);
  const id = useId();

  useGSAP(
    () => {
      if (!nearViewport) return;
      const root = container.current;
      const stageElement = stage.current;
      const viewportElement = viewport.current;
      const trackElement = track.current;
      if (!root || !stageElement || !viewportElement || !trackElement) return;
      const media = gsap.matchMedia();
      media.add(AUDIENCE_IMMERSIVE_MEDIA, () => {
        root.dataset.immersive = "true";
        const panels = panelRefs.current.filter(
          (panel): panel is HTMLDivElement => panel !== null,
        );
        const chapters = panels.length;
        const panelWidth = () =>
          panels[0]?.getBoundingClientRect().width ||
          viewportElement.clientWidth;
        const updateChapter = (self: ScrollTrigger) => {
          const chapter = Math.min(
            chapters - 1,
            Math.floor(self.progress * chapters + 0.175),
          );
          if (chapter !== activeRef.current) {
            activeRef.current = chapter;
            setActive(chapter);
          }
        };
        gsap.set(trackElement, { x: 0 });
        const timeline = gsap.timeline({
          scrollTrigger: {
            trigger: scrollSpace.current || stageElement,
            start: "top 96px",
            end: () =>
              `+=${window.innerHeight * Math.max(1, chapters - 1) * 0.85}`,
            pin: stageElement,
            pinSpacing: false,
            scrub: getScrollScrub(0.4),
            invalidateOnRefresh: true,
            onUpdate: updateChapter,
            onRefresh: updateChapter,
          },
        });
        panels.slice(1).forEach((_, index) => {
          timeline.to(
            trackElement,
            {
              x: () => -panelWidth() * (index + 1),
              duration: 0.35,
              ease: "none",
            },
            index + 0.65,
          );
        });
        panels.forEach((panel, index) => {
          const entrance = Math.max(0, index - 0.35);
          const art = panel.querySelector<HTMLElement>("[data-audience-art]");
          const phone = panel.querySelector<HTMLElement>(
            "[data-audience-phone]",
          );
          const copyLines = panel.querySelectorAll<HTMLElement>(
            "[data-audience-copy] > *",
          );
          // Scene layers move independently while the measured rail stays intact.
          if (art) {
            timeline.fromTo(
              art,
              { xPercent: -4 },
              {
                xPercent: 4,
                duration: Math.min(chapters, index + 1) - entrance,
                ease: "none",
              },
              entrance,
            );
          }
          if (phone) {
            timeline.fromTo(
              phone,
              {
                y: 30,
                rotation: index % 2 === 0 ? -3 : 3,
                transformOrigin: "center bottom",
              },
              { y: 0, rotation: 0, duration: 0.55, ease: "power2.out" },
              entrance,
            );
          }
          timeline.fromTo(
            copyLines,
            { y: 24, opacity: 0.7 },
            {
              y: 0,
              opacity: 1,
              duration: 0.42,
              stagger: 0.06,
              ease: "power2.out",
            },
            entrance,
          );
        });
        timeline.fromTo(
          "[data-audience-progress]",
          { scaleX: 0 },
          { scaleX: 1, duration: chapters, ease: "none" },
          0,
        );
        trigger.current = timeline.scrollTrigger || null;
        if (trigger.current) updateChapter(trigger.current);
        return () => {
          trigger.current = null;
          delete root.dataset.immersive;
        };
      });
      media.add(
        `${NATIVE_SCROLL_QUERY} and (prefers-reduced-motion: no-preference)`,
        () => {
          if (!supportsNativeScrollMotion()) return;
          const motion = createScrollAnimator(root);
          motion.animate(
            stageElement,
            [
              { transform: "translateY(18px)", opacity: 0.8 },
              { transform: "translateY(0)", opacity: 1 },
            ],
            { rangeEnd: "entry 85%" },
          );
          return () => motion.revert();
        },
      );
      return () => media.revert();
    },
    {
      scope: container,
      dependencies: [nearViewport, content],
      revertOnUpdate: true,
    },
  );

  useGSAP(
    () => {
      if (!nearViewport || trigger.current) return;
      const media = gsap.matchMedia();
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          native: NATIVE_SCROLL_QUERY,
        },
        (context) => {
          if (!context.conditions?.motion) return;
          if (supportsNativeScrollMotion()) {
            const panel = container.current?.querySelector(
              `[data-audience-panel="${active}"]`,
            );
            const animation = panel?.animate(
              [
                { transform: "translateY(12px)", opacity: 0.6 },
                { transform: "translateY(0)", opacity: 1 },
              ],
              { duration: 280, easing: "cubic-bezier(0.2, 0.6, 0.3, 1)" },
            );
            return () => animation?.cancel();
          }
          gsap.fromTo(
            `[data-audience-panel="${active}"]`,
            { opacity: 0.6, y: 12 },
            { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" },
          );
        },
      );
      return () => media.revert();
    },
    {
      scope: container,
      dependencies: [nearViewport, active],
      revertOnUpdate: true,
    },
  );

  function select(index: number) {
    const currentTrigger = trigger.current;
    if (currentTrigger) {
      window.scrollTo({
        top:
          currentTrigger.start +
          (index / content.items.length) *
            (currentTrigger.end - currentTrigger.start),
        behavior: "smooth",
      });
    } else if (
      scrollSpace.current &&
      window.matchMedia(AUDIENCE_IMMERSIVE_MEDIA).matches
    ) {
      const start =
        scrollSpace.current.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({
        top:
          start +
          (index / content.items.length) *
            window.innerHeight *
            Math.max(1, content.items.length - 1) *
            0.85,
        behavior: "smooth",
      });
    } else {
      activeRef.current = index;
      setActive(index);
    }
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % content.items.length;
    else if (event.key === "ArrowLeft")
      next = (index - 1 + content.items.length) % content.items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = content.items.length - 1;
    else return;
    event.preventDefault();
    select(next);
    tabs.current[next]?.focus({ preventScroll: true });
  }

  return (
    <section
      ref={container}
      aria-labelledby={`${id}-heading`}
      className="group/audience mx-auto w-[calc(100%-32px)] max-w-[1240px] py-24 md:w-[calc(100%-64px)] md:py-36"
    >
      <div
        ref={scrollSpace}
        data-audience-scroll-space
        className="relative [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:pb-[var(--audience-scroll-distance)]"
        style={
          {
            "--audience-scroll-distance": `${Math.max(1, content.items.length - 1) * 85}dvh`,
          } as CSSProperties
        }
      >
        <div
          ref={stage}
          data-audience-stage
          data-audience-phase={active}
          className="flex flex-col [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:h-[calc(100dvh-120px)] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:max-h-[800px]"
        >
          <div className="mb-8 shrink-0 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:mb-5">
            <h2
              id={`${id}-heading`}
              className="max-w-[900px] text-balance text-[clamp(32px,4.7vw,62px)] font-medium leading-[1.04] tracking-[-.055em] text-marketing-ink [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:text-[clamp(32px,3.5vw,48px)]"
            >
              {content.title}
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-marketing-muted sm:text-lg [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:mt-2 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:text-sm">
              {content.description}
            </p>
          </div>
          <div className="relative mb-5 shrink-0">
            <div
              role="tablist"
              aria-labelledby={`${id}-heading`}
              className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3"
            >
              {content.items.map((item, index) => (
                <button
                  key={item.name}
                  ref={(node) => {
                    tabs.current[index] = node;
                  }}
                  id={`${id}-tab-${index}`}
                  role="tab"
                  type="button"
                  aria-selected={active === index}
                  aria-controls={`${id}-panel-${index}`}
                  tabIndex={active === index ? 0 : -1}
                  onClick={() => select(index)}
                  onKeyDown={(event) => onTabKey(event, index)}
                  className={cn(
                    "min-h-11 cursor-pointer rounded-full border px-5 py-2 text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-marketing-accent-text",
                    active === index
                      ? "border-marketing-accent bg-marketing-accent text-marketing-accent-ink"
                      : "border-marketing-border text-marketing-muted hover:bg-marketing-soft",
                  )}
                >
                  {item.name}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="mt-4 hidden h-px overflow-hidden bg-marketing-border [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:block"
            >
              <div
                data-audience-progress
                className="h-full origin-left bg-marketing-accent"
              />
            </div>
          </div>
          <div
            ref={viewport}
            className="min-h-0 overflow-hidden rounded-3xl [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:flex-1"
          >
            <div
              ref={track}
              className="grid w-full [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:flex [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:h-full"
            >
              {content.items.map((item, index) => (
                <div
                  key={item.name}
                  ref={(node) => {
                    panelRefs.current[index] = node;
                  }}
                  data-audience-panel={index}
                  id={`${id}-panel-${index}`}
                  role="tabpanel"
                  aria-labelledby={`${id}-tab-${index}`}
                  aria-hidden={active !== index}
                  inert={active !== index}
                  tabIndex={active === index ? 0 : -1}
                  className={cn(
                    "relative isolate col-start-1 row-start-1 w-full min-w-0 shrink-0 overflow-hidden rounded-3xl p-6 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:block [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:h-full [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:px-10 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:py-6",
                    compositions[index % compositions.length].surface,
                    active !== index && "hidden",
                  )}
                >
                  <Image
                    data-audience-art
                    src={compositions[index % compositions.length].image}
                    alt=""
                    fill
                    sizes="(min-width: 1304px) 1240px, (min-width: 768px) calc(100vw - 64px), calc(100vw - 32px)"
                    className={cn(
                      "-z-20 opacity-55",
                      index % 2 === 0 ? "object-contain" : "object-cover",
                      compositions[index % compositions.length].position,
                    )}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 bg-linear-to-r from-black/75 via-black/30 to-black/15"
                  />
                  <div className="flex h-full flex-col items-center justify-center gap-8 sm:flex-row sm:gap-10 [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:justify-between">
                    <div
                      data-audience-copy
                      className="max-w-xl text-white sm:flex-1"
                    >
                      <p className="mb-4 text-sm font-medium text-white/75">
                        {item.name}
                      </p>
                      <h3 className="max-w-[18ch] text-balance text-[clamp(30px,4vw,52px)] font-medium leading-[1.06] tracking-[-.04em] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:text-[clamp(30px,3.5vw,48px)]">
                        {item.title}
                      </h3>
                      <p className="mt-4 max-w-[40ch] text-base leading-relaxed text-white/80">
                        {item.description}
                      </p>
                    </div>
                    <AudienceDemo
                      item={item}
                      index={index}
                      label={content.exampleLabel}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <noscript>
        <div className="mt-10 grid gap-8 text-marketing-ink md:grid-cols-3">
          {content.items.slice(1).map((item) => (
            <article key={item.name}>
              <p className="mb-3 text-sm text-marketing-muted">{item.name}</p>
              <h3 className="text-balance text-2xl font-medium leading-tight">
                {item.title}
              </h3>
              <p className="mt-3 text-base leading-relaxed text-marketing-muted">
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </noscript>
    </section>
  );
}
