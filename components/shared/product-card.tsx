"use client";

import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { ProductLayout } from "@/lib/product-layout";

export type ProductCardLabels = {
  open: string;
  photo: string;
  previous: string;
  next: string;
};

function ProductPhoto({
  src,
  alt,
  fallback,
}: {
  src?: string;
  alt: string;
  fallback: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <span
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        className="flex size-full flex-col items-center justify-center gap-2 bg-[#ecece5] p-3 text-center text-xs text-[#6d7263]"
      >
        <ImageOff aria-hidden className="size-6" />
        {fallback}
      </span>
    );
  return (
    // Marketplace photos retain their full frame; a failed photo never changes the card's height.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="size-full object-contain"
    />
  );
}

/** The storefront and landing demonstration use the same card; demos omit href. */
export function ProductCardView({
  title,
  merchant,
  images,
  href,
  layout,
  labels,
  buttonStyle,
}: {
  title: string;
  merchant: string;
  images: readonly string[];
  href?: string;
  layout: ProductLayout;
  labels: ProductCardLabels;
  buttonStyle: CSSProperties;
}) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, Math.max(0, images.length - 1));
  const Destination = href ? "a" : "div";
  const TitleLink = href ? "a" : "span";
  const destination = href
    ? { href, target: "_blank", rel: "noopener noreferrer" }
    : {};
  const photo = (
    <ProductPhoto
      key={images[index] || "missing"}
      src={images[index]}
      alt={`${title} — ${labels.photo} ${index + 1}`}
      fallback={labels.photo}
    />
  );

  if (layout === "compact")
    return (
      <Destination
        {...destination}
        title={title}
        style={buttonStyle}
        data-product-card="compact"
        className="flex h-16 min-w-0 items-center gap-3 overflow-hidden pr-4 text-left transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        <span className="size-16 shrink-0 overflow-hidden bg-[#ecece5]">
          <ProductPhoto
            key={images[0] || "missing"}
            src={images[0]}
            alt=""
            fallback={labels.photo}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium leading-5">
            {title}
          </span>
          <span className="mt-0.5 block text-[11px] leading-4 opacity-65">
            {merchant}
          </span>
        </span>
        <ExternalLink aria-hidden className="size-4 shrink-0" />
      </Destination>
    );

  const grid = layout === "grid";
  return (
    <article
      data-product-card={layout}
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-[16px] border border-white/10 bg-[#1e211a] text-[#f4f4ed] transition-colors hover:border-white/25"
    >
      <div
        className={`relative isolate w-full shrink-0 overflow-hidden bg-[#ecece5] ${grid ? "aspect-square max-h-64" : "aspect-[4/3] max-h-80"}`}
      >
        <Destination
          {...destination}
          aria-label={href ? `${labels.open}: ${title}` : undefined}
          className="block size-full focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#f2d456]"
        >
          {photo}
        </Destination>
        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label={`${labels.previous}: ${title}`}
              disabled={index === 0}
              onClick={() => setSelected(index - 1)}
              className="absolute left-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#171a14]/85 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-[#171a14] disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d456]"
            >
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              aria-label={`${labels.next}: ${title}`}
              disabled={index === images.length - 1}
              onClick={() => setSelected(index + 1)}
              className="absolute right-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#171a14]/85 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-[#171a14] disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d456]"
            >
              <ChevronRight aria-hidden className="size-4" />
            </button>
            <span
              aria-live="polite"
              className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#171a14]/85 px-2.5 py-1 text-[10px] font-medium tabular-nums text-white backdrop-blur-sm"
            >
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      <div className={`flex min-w-0 flex-1 flex-col ${grid ? "p-3" : "p-4"}`}>
        <h3
          className={`${grid ? "min-h-10 text-[13px] leading-5" : "text-[15px] leading-6"} font-medium tracking-[-.015em]`}
        >
          <TitleLink
            {...destination}
            title={title}
            className="line-clamp-2 break-words hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {title}
          </TitleLink>
        </h3>
        <p className="mt-1 text-[11px] leading-5 opacity-65">{merchant}</p>
        <div className="mt-auto pt-3">
          <Destination
            {...destination}
            style={buttonStyle}
            className={`flex min-h-11 items-center justify-center gap-1.5 py-2.5 text-center font-semibold transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${grid ? "px-2 text-[11px]" : "px-4 text-[13px]"}`}
          >
            <span>{labels.open}</span>
            <ExternalLink aria-hidden className="size-3.5 shrink-0" />
          </Destination>
        </div>
      </div>
    </article>
  );
}
