"use client";

import { getLinkButtonStyle } from "@/lib/link-style";
import type { LinkStyleConfig } from "@/types";
import type { Link } from "@prisma/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { merchantName, type ProductConfig } from "@/lib/affiliate-product";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useState } from "react";

export default function ProductCard({
  link,
  product,
  translations: t,
  defaultStyle,
  radius,
}: {
  link: Link;
  defaultStyle: LinkStyleConfig;
  radius: string;
  product: ProductConfig;
  translations: Dictionary["public"]["shopee"];
}) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, product.images.length - 1);
  const buttonStyle = getLinkButtonStyle(link, defaultStyle, radius);
  const href = `/api/click/${link.id}`;
  return (
    <article className="overflow-hidden rounded-2xl border border-white/15 bg-white/5 text-white">
      <a
        href={href}
        target="_blank"
        rel="noopener"
        aria-label={`${t.open}: ${link.label}`}
        className="block aspect-square bg-white focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-primary"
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
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#ff9c7b]">{merchantName[product.merchant]}</span>
          {product.images.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t.previous}
                disabled={index === 0}
                onClick={() => setSelected(index - 1)}
                className="grid size-11 place-items-center rounded-full border border-white/15 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronLeft aria-hidden className="size-4" />
              </button>
              <span aria-live="polite" className="text-xs tabular-nums">
                {index + 1} / {product.images.length}
              </span>
              <button
                type="button"
                aria-label={t.next}
                disabled={index === product.images.length - 1}
                onClick={() => setSelected(index + 1)}
                className="grid size-11 place-items-center rounded-full border border-white/15 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronRight aria-hidden className="size-4" />
              </button>
            </div>
          )}
        </div>
        <h3 className="text-base font-semibold leading-snug">
          <a
            href={href}
            target="_blank"
            rel="noopener"
            className="hover:underline focus-visible:outline-2 focus-visible:outline-white"
          >
            {link.label}
          </a>
        </h3>
        <a
          href={href}
          target="_blank"
          rel="noopener"
          style={buttonStyle}
          className="flex min-h-12 items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {t.open}
          <ExternalLink aria-hidden className="size-4" />
        </a>
      </div>
    </article>
  );
}
