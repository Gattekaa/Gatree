"use client";

import { useNearViewport } from "@/hooks/use-near-viewport";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  CalendarDays,
  Camera,
  Folder,
  Lightbulb,
  Link2,
  Mail,
  Music2,
  Play,
} from "lucide-react";
import { useRef, type CSSProperties } from "react";
import { PreviewContent } from "@/components/editor/preview/preview-content";
import { GatreeLogo } from "@/components/shared/logo";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import {
  createScrollAnimator,
  getScrollScrub,
  NATIVE_SCROLL_QUERY,
  supportsNativeScrollMotion,
} from "@/lib/marketing-scroll";
import { CinematicField } from "./cinematic-field";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const icons = [
  Music2,
  Play,
  Folder,
  Mail,
  Camera,
  Lightbulb,
  CalendarDays,
  Link2,
];
const positions = [
  [-0.32, -0.3, -3],
  [-0.32, -0.1, -1],
  [-0.32, 0.1, 1],
  [-0.32, 0.3, 3],
  [0.32, -0.3, 3],
  [0.32, -0.1, 1],
  [0.32, 0.1, -1],
  [0.32, 0.3, -3],
];

export function UniverseScene({
  campaign,
  profileAddress,
}: {
  campaign: Dictionary["marketing"]["campaign"];
  profileAddress: string;
}) {
  const root = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const nearViewport = useNearViewport(root, "100px 0px");
  const persona = campaign.audience.items[0];

  useGSAP(
    () => {
      const element = root.current;
      const stage = stageRef.current;
      const art = artRef.current;
      if (!nearViewport || !element || !stage || !art) return;
      const media = gsap.matchMedia();
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          desktop: "(min-width: 1024px) and (min-height: 760px)",
          native: NATIVE_SCROLL_QUERY,
        },
        (context) => {
          if (!context.conditions?.motion) return;
          if (context.conditions.native && supportsNativeScrollMotion()) {
            element.dataset.motion = "true";
            element.dataset.nativeMotion = "true";
            let animator = createScrollAnimator(art);
            const configure = () => {
              // Keep the fan intact until the art has entered the viewport.
              const range = { rangeStart: "entry 100%", rangeEnd: "exit 15%" };
              const duration = 1.1;
              const nodes = Array.from(
                element.querySelectorAll<HTMLElement>("[data-universe-node]"),
              );
              const hub = element.querySelector<HTMLElement>(
                "[data-universe-hub]",
              );
              // Batch dimensions before attaching animations; no gesture-time reads.
              const width = art.clientWidth;
              const height = art.clientHeight;
              const hubWidth = hub?.clientWidth || 64;
              const hubHeight = hub?.clientHeight || hubWidth;
              const sizes = nodes.map((node) => ({
                width: node.clientWidth,
                height: node.clientHeight,
              }));
              nodes.forEach((node, index) => {
                const [fanX, fanY] = positions[index];
                const xLimit = Math.max(
                  0,
                  width / 2 - sizes[index].width / 2 - 8,
                );
                const yLimit = Math.max(
                  0,
                  height / 2 - sizes[index].height / 2 - 8,
                );
                const startX = Math.max(
                  -xLimit,
                  Math.min(
                    xLimit,
                    width * (width < 640 ? Math.sign(fanX) * 0.35 : fanX),
                  ),
                );
                const startY = Math.max(
                  -yLimit,
                  Math.min(yLimit, height * fanY),
                );
                const endX =
                  (index < 4 ? -1 : 1) *
                  (hubWidth / 2 + sizes[index].width / 2 + 4);
                const endY = ((index % 4) - 1.5) * hubHeight * 0.2;
                const entrance =
                  index < 4 ? 0.12 + index * 0.03 : 0.34 + (index - 4) * 0.025;
                const initial = `translate3d(${startX}px, ${startY}px, 0)`;
                const final = `translate3d(${endX}px, ${endY}px, 0)`;
                animator.animate(
                  node,
                  [
                    { offset: 0, transform: initial, opacity: 1 },
                    {
                      offset: entrance / duration,
                      transform: initial,
                      opacity: 1,
                      easing: "cubic-bezier(.65,0,.35,1)",
                    },
                    {
                      offset: (entrance + 0.12) / duration,
                      transform: final,
                      opacity: 0,
                    },
                    { offset: 1, transform: final, opacity: 0 },
                  ],
                  range,
                );
              });
              animator.animate(
                hub,
                [
                  { offset: 0, transform: "scale(1)", opacity: 1 },
                  { offset: 0.3 / duration, transform: "scale(1)", opacity: 1 },
                  {
                    offset: 0.335 / duration,
                    transform: "scale(1.035)",
                    opacity: 1,
                  },
                  {
                    offset: 0.37 / duration,
                    transform: "scale(1)",
                    opacity: 1,
                  },
                  {
                    offset: 0.47 / duration,
                    transform: "scale(1)",
                    opacity: 1,
                  },
                  {
                    offset: 0.505 / duration,
                    transform: "scale(1.035)",
                    opacity: 1,
                  },
                  {
                    offset: 0.515 / duration,
                    transform: "scale(1.02)",
                    opacity: 1,
                  },
                  {
                    offset: 0.54 / duration,
                    transform: "scale(1)",
                    opacity: 0,
                  },
                  { offset: 1, transform: "scale(1)", opacity: 0 },
                ],
                range,
              );
              const reveal = (
                selector: string,
                start: number,
                end: number,
                y: number,
              ) => {
                animator.animate(
                  element.querySelector(selector),
                  [
                    {
                      offset: 0,
                      transform: `translate3d(0, ${y}px, 0)`,
                      opacity: 0,
                    },
                    {
                      offset: start / duration,
                      transform: `translate3d(0, ${y}px, 0)`,
                      opacity: 0,
                    },
                    {
                      offset: end / duration,
                      transform: "translate3d(0, 0, 0)",
                      opacity: 1,
                    },
                    {
                      offset: 1,
                      transform: "translate3d(0, 0, 0)",
                      opacity: 1,
                    },
                  ],
                  range,
                );
              };
              reveal("[data-universe-phone]", 0.55, 0.7, 20);
              reveal("[data-universe-end]", 0.59, 0.66, 8);
              reveal("[data-universe-address]", 0.74, 0.84, 8);
              animator.animate(
                element.querySelector("[data-universe-start]"),
                [
                  { offset: 0, transform: "translate3d(0, 0, 0)", opacity: 1 },
                  {
                    offset: 0.53 / duration,
                    transform: "translate3d(0, 0, 0)",
                    opacity: 1,
                  },
                  {
                    offset: 0.585 / duration,
                    transform: "translate3d(0, -8px, 0)",
                    opacity: 0,
                  },
                  {
                    offset: 1,
                    transform: "translate3d(0, -8px, 0)",
                    opacity: 0,
                  },
                ],
                range,
              );
              animator.animate(
                element.querySelector("[data-universe-field]"),
                [
                  { offset: 0, opacity: 1 },
                  { offset: 0.55 / duration, opacity: 1 },
                  { offset: 0.7 / duration, opacity: 0.25 },
                  { offset: 1, opacity: 0.25 },
                ],
                range,
              );
            };
            configure();
            let previousWidth = window.innerWidth;
            let timer = 0;
            const onResize = () => {
              if (window.innerWidth === previousWidth) return;
              previousWidth = window.innerWidth;
              window.clearTimeout(timer);
              timer = window.setTimeout(() => {
                animator.revert();
                animator = createScrollAnimator(art);
                configure();
              }, 120);
            };
            window.addEventListener("resize", onResize);
            return () => {
              window.removeEventListener("resize", onResize);
              window.clearTimeout(timer);
              animator.revert();
              delete element.dataset.motion;
              delete element.dataset.nativeMotion;
            };
          }
          const pinned = !!context.conditions.desktop;
          element.dataset.motion = "true";
          if (pinned) element.dataset.pinned = "true";
          const nodes = gsap.utils.toArray<HTMLElement>(
            "[data-universe-node]",
            element,
          );
          const hub = element.querySelector<HTMLElement>("[data-universe-hub]");
          const phone = element.querySelector<HTMLElement>(
            "[data-universe-phone]",
          );
          // Read dimensions together before GSAP writes transforms. Re-read only
          // on refresh so responsive paths stay accurate without layout thrashing.
          let artWidth = 0;
          let artHeight = 0;
          let hubWidth = 108;
          let hubHeight = 108;
          const nodeSizes = new Map<
            HTMLElement,
            { width: number; height: number }
          >();
          const measure = () => {
            artWidth = art.clientWidth;
            artHeight = art.clientHeight;
            hubWidth = hub?.clientWidth || 108;
            hubHeight = hub?.clientHeight || 108;
            for (const node of nodes) {
              nodeSizes.set(node, {
                width: node.clientWidth,
                height: node.clientHeight,
              });
            }
          };
          measure();
          const publishProgress = (progress: number) => {
            element.dataset.sceneProgress = progress.toFixed(3);
            element.dispatchEvent(
              new CustomEvent("gatree:scene-progress", {
                detail: progress,
              }),
            );
            const phase = progress < 0.11 ? "1" : progress < 0.5 ? "2" : "3";
            if (stage.dataset.universePhase !== phase)
              stage.dataset.universePhase = phase;
          };
          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: pinned ? stage : art,
              start: pinned ? "top 96px" : "top 45%",
              end: pinned
                ? () => `+=${window.innerHeight * 1.15}`
                : "bottom 60%",
              pin: pinned ? stage : false,
              pinSpacing: false,
              scrub: getScrollScrub(0.45),
              invalidateOnRefresh: true,
              onRefreshInit: measure,
              onRefresh: (self) =>
                publishProgress(self.animation?.progress() ?? 0),
            },
          });
          nodes.forEach((node, index) => {
            const [fanX, fanY, tilt] = positions[index];
            const coordinate = (axis: "x" | "y", fraction: number) => {
              const size = axis === "x" ? artWidth : artHeight;
              const nodeSize =
                axis === "x"
                  ? nodeSizes.get(node)!.width
                  : nodeSizes.get(node)!.height;
              const limit = Math.max(0, size / 2 - nodeSize * 0.5 - 8);
              if (axis === "x" && artWidth < 640)
                fraction = Math.sign(fraction) * 0.35;
              return gsap.utils.clamp(-limit, limit, size * fraction);
            };
            // Left group settles before the right group begins; no overlapping swarm.
            const entrance =
              index < 4 ? 0.12 + index * 0.03 : 0.34 + (index - 4) * 0.025;
            timeline.fromTo(
              node,
              {
                x: () => coordinate("x", fanX),
                y: () => coordinate("y", fanY),
                rotation: pinned ? tilt : 0,
                opacity: 1,
              },
              {
                x: () =>
                  (index < 4 ? -1 : 1) *
                  (hubWidth / 2 + nodeSizes.get(node)!.width / 2 + 4),
                y: () => ((index % 4) - 1.5) * hubHeight * 0.2,
                rotation: 0,
                opacity: 0,
                duration: 0.12,
                ease: "power2.inOut",
              },
              entrance,
            );
          });
          if (hub) {
            gsap.set(hub, { opacity: 1, scale: 1 });
            for (const arrival of [0.3, 0.47]) {
              timeline.to(
                hub,
                {
                  scale: 1.035,
                  borderColor: "#f0cf56",
                  duration: 0.035,
                  ease: "power1.out",
                },
                arrival,
              );
              timeline.to(
                hub,
                {
                  scale: 1,
                  borderColor: "rgba(240,207,86,0.35)",
                  duration: 0.035,
                  ease: "power1.inOut",
                },
                arrival + 0.035,
              );
            }
            timeline.to(hub, { opacity: 0, duration: 0.025 }, 0.515);
          }
          // The page only appears after every chip and the hub have disappeared.
          timeline.fromTo(
            phone,
            { opacity: 0, y: 20 },
            { opacity: 1, y: 0, duration: 0.15, ease: "power2.out" },
            0.55,
          );
          timeline.fromTo(
            "[data-universe-field]",
            { opacity: 1 },
            { opacity: 0.25, duration: 0.15, ease: "none" },
            0.55,
          );
          timeline.to(
            "[data-universe-start]",
            { opacity: 0, y: -8, duration: 0.055 },
            0.53,
          );
          timeline.fromTo(
            "[data-universe-end]",
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 0.07 },
            0.59,
          );
          timeline.fromTo(
            "[data-universe-address]",
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 0.1 },
            0.74,
          );
          timeline.to({}, { duration: 0.26 }, 0.84);
          timeline.eventCallback("onUpdate", () =>
            publishProgress(timeline.progress()),
          );
          publishProgress(timeline.progress());
          return () => {
            delete element.dataset.motion;
            delete element.dataset.pinned;
          };
        },
      );
      return () => media.revert();
    },
    { scope: root, dependencies: [nearViewport], revertOnUpdate: true },
  );

  return (
    <section
      ref={root}
      id="seu-mundo"
      aria-label={campaign.statement.line1 + " " + campaign.statement.line2}
      className="group/universe scroll-mt-24 px-5 py-24 sm:px-8 lg:px-10 lg:py-32"
    >
      {/* Space matches the scroll distance even before GSAP creates its pin spacer. */}
      <div className="mx-auto max-w-[1280px] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:pb-[115vh]">
        <div
          ref={stageRef}
          data-universe-stage
          data-universe-phase="1"
          className="flex w-full flex-col text-center [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:h-[calc(100dvh-110px)] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:max-h-[860px]"
        >
          <div className="relative z-20 shrink-0">
            <div className="grid">
              <h2
                data-universe-start
                className="col-start-1 row-start-1 mx-auto max-w-4xl text-[clamp(2.4rem,5.2vw,4.7rem)] leading-[1.04] font-semibold tracking-[-.055em] text-balance"
              >
                {campaign.statement.line1}{" "}
                <span className="text-marketing-accent-text">
                  {campaign.statement.line2}
                </span>
              </h2>
              <p
                data-universe-end
                aria-hidden="true"
                className="text-marketing-accent-text col-start-1 row-start-1 mx-auto max-w-4xl text-[clamp(2.4rem,5.2vw,4.7rem)] leading-[1.04] font-semibold tracking-[-.055em] text-balance opacity-0"
              >
                {campaign.universe.assembledTitle}
              </p>
            </div>
            <p className="text-marketing-muted mx-auto mt-4 max-w-xl text-sm leading-relaxed text-pretty sm:text-base">
              {campaign.universe.description}
            </p>
          </div>
          <div
            ref={artRef}
            data-universe-art
            className="relative isolate mx-auto mt-5 flex h-[490px] min-h-[440px] w-full min-w-0 flex-1 items-center justify-center overflow-hidden [perspective:1100px] sm:h-[560px] [@media(min-width:1024px)_and_(min-height:760px)_and_(prefers-reduced-motion:no-preference)]:min-h-0"
          >
            <div
              data-universe-field
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 opacity-100"
            >
              {nearViewport ? (
                <CinematicField
                  variant="network"
                  className="absolute inset-0"
                />
              ) : null}
            </div>
            <div
              className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              <div
                data-universe-hub
                className="hidden size-10 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#f0cf56]/35 bg-[#191a17] text-white shadow-[0_12px_40px_#00000020] group-data-[motion=true]/universe:flex min-[374px]:size-16 min-[374px]:rounded-2xl lg:size-[150px] lg:gap-2 lg:rounded-[28px]"
              >
                <GatreeLogo
                  size="lg"
                  className="h-5 w-5 text-[#f0cf56] min-[374px]:h-7 min-[374px]:w-7 lg:h-16 lg:w-16"
                />
                <span className="text-[8px] font-semibold tracking-[-.05em] min-[374px]:text-[11px] lg:text-[23px]">
                  Gatree
                </span>
              </div>
            </div>
            {campaign.universe.nodes.map((label, index) => {
              const Icon = icons[index];
              return (
                <div
                  key={label}
                  aria-hidden="true"
                  style={
                    {
                      "--node-x": `${50 + positions[index][0] * 100}%`,
                      "--node-y": `${50 + positions[index][1] * 100}%`,
                    } as CSSProperties
                  }
                  className="pointer-events-none absolute top-[var(--node-y)] left-[var(--node-x)] z-0 hidden -translate-x-1/2 -translate-y-1/2 group-data-[motion=true]/universe:top-1/2 group-data-[motion=true]/universe:left-1/2 group-data-[motion=true]/universe:block"
                >
                  <div
                    data-universe-node
                    className="border-marketing-accent/15 bg-marketing-surface text-marketing-ink flex h-[72px] w-[108px] items-center justify-center gap-2 rounded-xl border px-3 lg:h-[84px] lg:w-[166px]"
                  >
                    <Icon
                      aria-hidden="true"
                      className="text-marketing-accent-text size-[18px] shrink-0 lg:size-[22px]"
                      strokeWidth={1.5}
                    />
                    <span className="text-[11px] font-medium lg:text-sm">
                      {label}
                    </span>
                  </div>
                </div>
              );
            })}
            <div className="relative z-10 flex flex-col items-center">
              <figure
                data-universe-phone
                className="w-[260px] max-w-[calc(100vw-56px)] overflow-hidden rounded-[28px] border border-white/20 bg-[#191a17] text-white shadow-[0_18px_60px_#00000030] lg:w-[340px] [&>div]:py-4 [&>div>div:first-child]:size-10 [&>div>div:last-child]:mt-4 [&>div>div:nth-last-child(2)]:mt-4 [&>div>div:nth-last-child(2)]:gap-2 [&>div>div:nth-last-child(2)>div]:py-2"
              >
                <figcaption className="border-b border-white/10 px-3 py-2 text-[10px] text-white/60">
                  {campaign.audience.exampleLabel}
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
              <p
                data-universe-address
                className="border-marketing-accent/30 bg-marketing-accent/10 text-marketing-accent-text mt-4 rounded-full border px-4 py-2 text-xs font-semibold sm:text-sm"
              >
                {profileAddress}
              </p>
            </div>
          </div>
          <p className="text-marketing-muted mt-2 text-xs motion-reduce:hidden">
            {campaign.universe.hint}
          </p>
          <ul className="text-marketing-muted mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs group-data-[motion=true]/universe:hidden">
            {campaign.universe.nodes.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
