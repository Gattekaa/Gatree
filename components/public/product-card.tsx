"use client";

import { getLinkButtonStyle } from "@/lib/link-style";
import type { LinkStyleConfig } from "@/types";
import type { Link } from "@prisma/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { merchantName, type ProductConfig } from "@/lib/affiliate-product";
import type { ProductLayout } from "@/lib/product-layout";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useState } from "react";

export default function ProductCard({
  link,
  product,
  translations: t,
  defaultStyle,
  radius,
  layout = "list",
}: {
  link: Link;
  defaultStyle: LinkStyleConfig;
  radius: string;
  product: ProductConfig;
  translations: Dictionary["public"]["shopee"];
  layout?: ProductLayout;
}) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, product.images.length - 1);
  const buttonStyle = getLinkButtonStyle(link, defaultStyle, radius);
  const href = `/api/click/${link.id}`;
  if (layout === "compact")
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener"
        title={link.label}
        style={buttonStyle}
        data-product-card="compact"
        className="flex h-16 items-center gap-3 overflow-hidden pr-4 text-left transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        <span className="h-full w-16 shrink-0 bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.images[0]}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="size-full object-contain"
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-5">
            {link.label}
          </span>
          <span className="mt-0.5 block text-xs opacity-70">
            {merchantName[product.merchant]}
          </span>
        </span>
        <ExternalLink aria-hidden className="size-4 shrink-0" />
      </a>
    );
  const grid = layout === "grid";
  const controls =
    product.images.length > 1 ? (
      <div
        className={`flex items-center ${grid ? "justify-between px-1" : "gap-2"}`}
      >
        <button
          type="button"
          aria-label={`${t.previous}: ${link.label}`}
          disabled={index === 0}
          onClick={() => setSelected(index - 1)}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-white/15 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-white"
        >
          <ChevronLeft aria-hidden className="size-4" />
        </button>
        <span aria-live="polite" className="text-xs tabular-nums">
          {index + 1} / {product.images.length}
        </span>
        <button
          type="button"
          aria-label={`${t.next}: ${link.label}`}
          disabled={index === product.images.length - 1}
          onClick={() => setSelected(index + 1)}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-white/15 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-white"
        >
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
    ) : null;
  return (
    <article
      data-product-card={layout}
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-white/5 text-white"
    >
      <a
        href={href}
        target="_blank"
        rel="noopener"
        aria-label={`${t.open}: ${link.label}`}
        className={`block shrink-0 overflow-hidden bg-white focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-primary ${grid ? "h-40 sm:h-52" : "h-64 sm:h-80"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.images[index]}
          alt={`${link.label} — ${t.photo} ${index + 1}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-contain"
        />
      </a>
      {grid && controls && (
        <div className="border-b border-white/10 py-1">{controls}</div>
      )}
      <div className={`flex flex-1 flex-col gap-3 ${grid ? "p-3" : "p-4"}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#ff9c7b]">
            {merchantName[product.merchant]}
          </span>
          {!grid && controls}
        </div>
        <h3
          className={`${grid ? "text-sm" : "text-base"} font-semibold leading-snug`}
        >
          <a
            href={href}
            target="_blank"
            rel="noopener"
            className="block break-words hover:underline focus-visible:outline-2 focus-visible:outline-white"
          >
            {link.label}
          </a>
        </h3>
        <a
          href={href}
          target="_blank"
          rel="noopener"
          style={buttonStyle}
          className={`mt-auto flex min-h-12 items-center justify-center gap-2 py-3 text-sm font-semibold transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${grid ? "px-2" : "px-4"}`}
        >
          <span>{t.open}</span>
          <ExternalLink aria-hidden className="size-4 shrink-0" />
        </a>
      </div>
    </article>
  );
}
