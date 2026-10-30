"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { extensionCaptureCopy } from "./extension-capture-copy";

const durations = [2600, 1900, 4200, 1900];
const progress = [
  "scale-x-0",
  "scale-x-25",
  "scale-x-50",
  "scale-x-75",
  "scale-x-100",
];
const photoStyles = [
  "",
  "scale-125 -rotate-12 translate-x-2",
  "scale-150 translate-y-5",
];
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d456]";
function subscribeMotion(callback: () => void) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener("change", callback);
  return () => preference.removeEventListener("change", callback);
}
function readMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function subscribeVisibility(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}
function readVisibility() {
  return document.visibilityState === "visible";
}
function serverMotion() {
  return true;
}
function Photo({ index = 0 }: { index?: number }) {
  return (
    <span className="block size-full overflow-hidden bg-[#ecece5]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/product-demo/headphones.svg"
        alt=""
        width={320}
        height={320}
        loading="lazy"
        decoding="async"
        className={`size-full object-contain ${photoStyles[index]}`}
      />
    </span>
  );
}
function Tick() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="size-3.5"
    >
      <path
        d="m4 10 4 4 8-8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ExtensionCaptureDemo({ locale }: { locale: "pt" | "en" }) {
  const t = extensionCaptureCopy[locale];
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const [merchant, setMerchant] = useState<"Shopee" | "SHEIN">("Shopee");
  const [photos, setPhotos] = useState([0, 1, 2]);
  const reduced = useSyncExternalStore(
    subscribeMotion,
    readMotion,
    serverMotion,
  );
  const pageVisible = useSyncExternalStore(
    subscribeVisibility,
    readVisibility,
    serverMotion,
  );
  const running = playing && visible && pageVisible && !reduced && step < 4;

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.35 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(
      () => setStep((current) => Math.min(current + 1, 4)),
      durations[step],
    );
    // The real extension initially selects all available photos. The example then keeps two.
    const selection =
      step === 2 ? window.setTimeout(() => setPhotos([0, 1]), 1400) : undefined;
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(selection);
    };
  }, [running, step]);

  useEffect(() => {
    const element = screen.current;
    if (!element || reduced || typeof element.animate !== "function") return;
    const animation = element.animate(
      [
        { opacity: 0.55, transform: "translateY(8px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 360, easing: "cubic-bezier(.2,.7,.2,1)" },
    );
    return () => animation.cancel();
  }, [step, reduced]);

  function navigate(next: number) {
    setPlaying(false);
    setStep(next);
  }
  function advance() {
    setStep((current) => Math.min(current + 1, 4));
    setPlaying(!reduced);
  }
  function restart() {
    setPhotos([0, 1, 2]);
    setStep(0);
    setPlaying(!reduced);
  }
  function selectMerchant(next: "Shopee" | "SHEIN") {
    setMerchant(next);
    setPhotos([0, 1, 2]);
    setStep(0);
    setPlaying(false);
  }
  function selectPhoto(index: number) {
    setPlaying(false);
    setPhotos((current) =>
      current.includes(index)
        ? current.filter((photo) => photo !== index)
        : [...current, index],
    );
  }
  const inGatree = step >= 3;

  return (
    <figure
      ref={root}
      onFocusCapture={() => setPlaying(false)}
      aria-labelledby={`${id}-title`}
      data-capture-demo
      data-capture-step={step}
      className="min-w-0"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
        <div className="max-w-xl">
          <h3
            id={`${id}-title`}
            className="text-balance text-[clamp(1.6rem,3vw,2.3rem)] font-medium leading-tight tracking-[-.04em]"
          >
            {t.title}
          </h3>
          <p className="mt-3 max-w-[58ch] text-sm leading-relaxed opacity-65">
            {t.description}
          </p>
        </div>
        <div
          role="group"
          aria-label={t.stores}
          className="flex shrink-0 gap-1 rounded-full border border-current/15 p-1"
        >
          {(["Shopee", "SHEIN"] as const).map((store) => (
            <button
              key={store}
              type="button"
              aria-pressed={merchant === store}
              onClick={() => selectMerchant(store)}
              className={`min-h-10 rounded-full px-4 text-xs font-medium transition-colors ${focus} ${merchant === store ? "bg-[#f2d456] text-[#171a11]" : "hover:bg-current/5"}`}
            >
              {store}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-[22px] border border-[#777e61]/30 bg-[#141610] text-[#f4f4ed] shadow-[0_20px_60px_#13160e12]">
        <div className="flex h-11 min-w-0 items-center gap-3 border-b border-white/10 px-3 sm:px-5">
          <span aria-hidden="true" className="hidden gap-1 sm:flex">
            <i className="size-1.5 rounded-full bg-[#a7ad9b]/50" />
            <i className="size-1.5 rounded-full bg-[#a7ad9b]/50" />
            <i className="size-1.5 rounded-full bg-[#a7ad9b]/50" />
          </span>
          <div
            aria-hidden="true"
            className="flex min-w-0 items-center gap-1 text-[10px] sm:text-xs"
          >
            <span
              className={`truncate rounded-t-lg px-3 py-2 ${!inGatree ? "bg-white/10 text-white" : "text-[#aeb59f]"}`}
            >
              {merchant} · {t.example}
            </span>
            <span
              className={`shrink-0 rounded-t-lg px-3 py-2 ${inGatree ? "bg-white/10 text-white" : "text-[#aeb59f]"}`}
            >
              Gatree · {t.affiliates}
            </span>
          </div>
        </div>
        <div className="flex h-9 min-w-0 items-center gap-2 border-b border-white/10 px-4 text-[10px] text-[#aeb59f] sm:px-6 sm:text-xs">
          <span aria-hidden="true">↳</span>
          <span data-capture-address className="truncate">
            {inGatree
              ? "gatree.vercel.app/affiliates"
              : merchant === "Shopee"
                ? "shopee.com.br/…/product"
                : "br.shein.com/…-p-example.html"}
          </span>
        </div>
        <div
          ref={screen}
          data-capture-screen
          className="relative isolate h-[560px] overflow-hidden sm:h-[540px]"
        >
          {step < 3 ? (
            <>
              <div className="absolute inset-0 bg-[#f5f5f0] text-[#262a22]">
                <div className="flex h-12 items-center justify-between border-b border-[#262a22]/10 px-5 text-xs">
                  <span
                    className={`text-lg font-semibold ${merchant === "Shopee" ? "text-[#d84825]" : "tracking-[.1em]"}`}
                  >
                    {merchant}
                  </span>
                  <span className="text-[10px] text-[#6d7265]">
                    {t.example}
                  </span>
                </div>
                <div className="grid grid-cols-2 items-start gap-4 p-5 sm:gap-7 sm:p-7">
                  <div>
                    <div className="aspect-square max-w-[300px] overflow-hidden rounded-xl">
                      <Photo />
                    </div>
                    <div className="mt-3 flex gap-2">
                      {[0, 1, 2].map((index) => (
                        <div
                          key={index}
                          className="size-10 overflow-hidden rounded-md border border-[#394332]/15"
                        >
                          <Photo index={index} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="pt-2">
                    <p className="text-[10px] text-[#6d7265]">{merchant}</p>
                    <p className="mt-3 text-base font-semibold leading-snug tracking-tight sm:text-xl">
                      {t.product}
                    </p>
                    <p className="mt-4 text-xs leading-relaxed text-[#6d7265]">
                      {t.details}
                    </p>
                    <div aria-hidden="true" className="mt-6 space-y-3">
                      <div className="h-2 w-4/5 rounded-full bg-[#dfe1d7]" />
                      <div className="h-2 w-3/5 rounded-full bg-[#dfe1d7]" />
                      <div className="h-2 w-2/3 rounded-full bg-[#dfe1d7]" />
                    </div>
                  </div>
                </div>
              </div>
              <div
                className={`absolute inset-0 bg-[#141610]/20 transition-opacity duration-500 motion-reduce:transition-none ${step > 0 ? "opacity-100" : "pointer-events-none opacity-0"}`}
                aria-hidden="true"
              />
              {step > 0 && (
                <div
                  data-capture-panel
                  className="absolute right-3 top-3 z-10 w-[calc(100%-24px)] max-w-[340px] overflow-hidden rounded-2xl border border-[#60664d] bg-[#141610] shadow-[0_12px_40px_#13160e50] sm:right-5 sm:top-5"
                >
                  <div className="flex items-center gap-3 border-b border-[#363a2d] px-5 py-3">
                    <span
                      aria-hidden="true"
                      className="text-2xl font-semibold text-[#f2d456]"
                    >
                      g.
                    </span>
                    <p className="text-sm font-semibold">
                      Gatree
                      <span className="block text-[10px] font-normal text-[#aeb59f]">
                        {t.capture}
                      </span>
                    </p>
                    <button
                      type="button"
                      aria-label={t.close}
                      onClick={() => navigate(0)}
                      className={`ml-auto grid size-10 place-items-center rounded-full text-lg text-[#aeb59f] hover:bg-white/10 ${focus}`}
                    >
                      ×
                    </button>
                  </div>
                  <div className="p-5">
                    <p className="text-xl font-semibold leading-tight tracking-tight">
                      {t.captureTitle}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#aeb59f]">
                      {t.captureDescription}
                    </p>
                    {step === 1 ? (
                      <div aria-busy="true" className="mt-5">
                        <p className="flex items-center gap-2 text-xs text-[#f2d456]">
                          <span
                            aria-hidden="true"
                            className={`size-3 rounded-full border border-current border-r-transparent ${running ? "motion-safe:animate-spin" : ""}`}
                          />
                          {t.reading}
                        </p>
                        <div
                          className={`mt-4 h-9 rounded-lg bg-[#2b3023] ${running ? "motion-safe:animate-pulse" : ""}`}
                        />
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          {[0, 1, 2].map((index) => (
                            <span
                              key={index}
                              className={`aspect-square rounded-lg bg-[#2b3023] ${running ? "motion-safe:animate-pulse" : ""}`}
                            />
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="mt-4 text-[10px] text-[#aeb59f]">
                          {t.titleLabel}
                        </p>
                        <p className="mt-1 rounded-lg border border-[#464b39] bg-[#20231a] px-3 py-2 text-xs">
                          {t.product}
                        </p>
                        <fieldset className="mt-4">
                          <legend className="mb-2 text-[10px] text-[#aeb59f]">
                            {t.selected.replace(
                              "{count}",
                              String(photos.length),
                            )}
                          </legend>
                          <div className="grid grid-cols-3 gap-2">
                            {[0, 1, 2].map((index) => (
                              <button
                                key={index}
                                type="button"
                                aria-label={`${t.select} ${index + 1}`}
                                aria-pressed={photos.includes(index)}
                                onClick={() => selectPhoto(index)}
                                className={`relative aspect-square overflow-hidden rounded-lg border-2 ${focus} ${photos.includes(index) ? "border-[#f2d456]" : "border-transparent opacity-50"}`}
                              >
                                <Photo index={index} />
                                <span
                                  aria-hidden="true"
                                  className={`absolute right-1 top-1 grid size-5 place-items-center rounded-full ${photos.includes(index) ? "bg-[#f2d456] text-[#171a11]" : "border border-[#4d5741] bg-white"}`}
                                >
                                  {photos.includes(index) && <Tick />}
                                </span>
                              </button>
                            ))}
                          </div>
                        </fieldset>
                        <button
                          type="button"
                          disabled={!photos.length}
                          onClick={advance}
                          className={`mt-4 flex min-h-11 w-full items-center justify-center gap-3 rounded-full bg-[#f2d456] px-4 py-2 text-xs font-semibold text-[#171a11] transition-colors hover:bg-[#ffe574] disabled:opacity-40 ${focus}`}
                        >
                          {t.send}
                          <span aria-hidden="true">→</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={advance}
                disabled={step > 0}
                className={`absolute bottom-4 right-4 flex min-h-12 items-center gap-3 rounded-full border border-[#535b41] bg-[#141610] px-5 py-2.5 text-xs font-medium text-[#f4f4ed] shadow-lg disabled:pointer-events-none disabled:opacity-40 ${focus}`}
              >
                <span
                  aria-hidden="true"
                  className="text-xl font-semibold text-[#f2d456]"
                >
                  g.
                </span>
                {t.launcher}
              </button>
              {running && (step === 0 || step === 2) && (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 28 34"
                  className={`pointer-events-none absolute z-20 h-8 w-7 text-[#f2d456] drop-shadow-md motion-safe:animate-pulse ${step === 0 ? "bottom-2 right-8" : "right-[100px] top-[265px] sm:right-[108px] sm:top-[273px]"}`}
                >
                  <path
                    d="M3 2v26l7-7 6 11 5-3-6-10 10-1Z"
                    fill="currentColor"
                    stroke="#141610"
                    strokeWidth="2"
                  />
                </svg>
              )}
            </>
          ) : step === 3 ? (
            <div
              data-capture-transfer
              className="grid h-full place-items-center px-5"
            >
              <div className="w-full max-w-sm">
                <span
                  aria-hidden="true"
                  className="text-3xl font-semibold text-[#f2d456]"
                >
                  g.
                </span>
                <p className="mt-4 flex items-center gap-3 text-lg font-medium">
                  <span
                    aria-hidden="true"
                    className={`size-4 rounded-full border-2 border-[#f2d456] border-r-transparent ${running ? "motion-safe:animate-spin" : ""}`}
                  />
                  {t.receiving}
                </p>
                <p className="mt-3 text-xs leading-relaxed text-[#aeb59f]">
                  {t.preparing}
                </p>
                <div
                  aria-hidden="true"
                  className={`mt-6 grid grid-cols-[80px_1fr] gap-4 ${running ? "motion-safe:animate-pulse" : ""}`}
                >
                  <span className="h-24 rounded-xl bg-[#2b3023]" />
                  <div className="space-y-3 pt-2">
                    <span className="block h-3 w-4/5 rounded bg-[#2b3023]" />
                    <span className="block h-8 rounded bg-[#2b3023]" />
                    <span className="block h-3 w-3/5 rounded bg-[#2b3023]" />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div data-capture-draft className="h-full p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <span aria-hidden="true" className="text-xl text-[#f2d456]">
                    g.
                  </span>
                  {t.affiliates}
                </p>
                <span className="flex items-center gap-1.5 rounded-full bg-[#f2d456]/10 px-2.5 py-1.5 text-[10px] text-[#f2d456]">
                  <Tick />
                  {t.received}
                </span>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-[.8fr_1.2fr] sm:gap-6">
                <div>
                  <p className="text-[10px] text-[#aeb59f]">
                    {merchant} · {t.draft}
                  </p>
                  <p className="mt-2 text-xl font-medium tracking-tight">
                    {t.review}
                  </p>
                  <div className="mt-4 grid max-w-[240px] grid-cols-3 gap-2 sm:max-w-none sm:grid-cols-2">
                    {photos.map((index, position) => (
                      <div
                        key={index}
                        className="relative aspect-square max-h-28 overflow-hidden rounded-lg"
                      >
                        <Photo index={index} />
                        {position === 0 && (
                          <span className="absolute bottom-1 left-1 rounded bg-[#f2d456] px-2 py-0.5 text-[9px] font-medium text-[#171a11]">
                            {t.cover}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="text-[10px] text-[#aeb59f]">{t.titleLabel}</p>
                    <p className="mt-1 rounded-lg border border-[#464b39] bg-[#20231a] px-3 py-2.5 text-xs">
                      {t.product}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#aeb59f]">
                      {t.destination}
                    </p>
                    <p className="mt-1 rounded-lg border border-[#464b39] bg-[#20231a] px-3 py-2.5 text-[11px] text-[#aeb59f]">
                      {t.destinationHint}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#aeb59f]">{t.tree}</p>
                    <p className="mt-1 flex items-center justify-between rounded-lg border border-[#464b39] bg-[#20231a] px-3 py-2.5 text-xs">
                      {t.treeName}
                      <span aria-hidden="true">⌄</span>
                    </p>
                  </div>
                  <button
                    disabled
                    type="button"
                    className="min-h-10 w-full rounded-full bg-[#f2d456]/25 px-3 py-2 text-xs font-semibold text-[#f2d456]"
                  >
                    {t.publish}
                  </button>
                  <p className="text-[10px] leading-relaxed text-[#aeb59f]">
                    {t.reviewNotice}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
        <div aria-hidden="true" className="h-0.5 bg-[#343b29]">
          <div
            className={`h-full origin-left bg-[#f2d456] transition-transform duration-700 motion-reduce:transition-none ${progress[step]}`}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={t.stages}
          className="flex min-w-0 flex-wrap gap-1"
        >
          {t.steps.map((label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={step === index}
              onClick={() => navigate(index)}
              className={`flex min-h-11 items-center gap-2 rounded-full px-2.5 text-[11px] font-medium transition-colors sm:px-3 ${focus} ${step === index ? "bg-[#f2d456] text-[#171a11]" : "opacity-60 hover:bg-current/5 hover:opacity-100"}`}
            >
              <span className="tabular-nums">0{index + 1}</span>
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              step === 4
                ? restart()
                : reduced
                  ? navigate(step + 1)
                  : setPlaying((current) => !current)
            }
            className={`min-h-11 rounded-full border border-current/20 px-4 text-xs font-medium transition-colors hover:bg-current/5 ${focus}`}
          >
            {step === 4
              ? t.replay
              : reduced
                ? t.next
                : playing
                  ? t.pause
                  : t.play}
          </button>
          {step < 4 && (
            <button
              type="button"
              onClick={restart}
              className={`min-h-11 rounded-full px-3 text-xs opacity-60 hover:opacity-100 ${focus}`}
            >
              {t.replay}
            </button>
          )}
        </div>
      </div>
      <p
        aria-live={running ? "off" : "polite"}
        className="mt-2 min-h-10 max-w-[68ch] text-sm leading-relaxed opacity-75"
      >
        {t.explanations[step]}
      </p>
      <figcaption className="mt-2 text-xs leading-relaxed opacity-50">
        {t.caption}
      </figcaption>
    </figure>
  );
}
