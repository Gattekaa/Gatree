"use client";

import { useId, useState } from "react";
import { ProductCardView } from "@/components/shared/product-card";

export type ProductLayoutDemoContent = {
  label: string;
  caption: string;
  profile: string;
  bio: string;
  layouts: { list: string; grid: string; compact: string };
  hints: { list: string; grid: string; compact: string };
  products: string[];
  open: string;
  photo: string;
  previous: string;
  next: string;
};

const layouts = ["list", "grid", "compact"] as const;
const images = ["headphones", "bag", "bottle"];

export function ProductLayoutDemo({
  content: t,
}: {
  content: ProductLayoutDemoContent;
}) {
  const [layout, setLayout] = useState<(typeof layouts)[number]>("grid");
  const id = useId();

  return (
    <figure className="min-w-0 overflow-hidden rounded-[28px] border border-[#777e61]/25 bg-[#25281f] p-4 text-[#f4f4e9] sm:p-6">
      <div
        role="group"
        aria-label={t.label}
        className="mx-auto mb-4 flex max-w-[360px] gap-1 rounded-full bg-[#14160f] p-1"
      >
        {layouts.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={layout === mode}
            aria-describedby={`${id}-hint`}
            onClick={() => setLayout(mode)}
            className={`min-h-11 min-w-0 flex-1 rounded-full px-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d456] ${layout === mode ? "bg-[#f2d456] text-[#171a11]" : "text-[#bfc3b2] hover:bg-white/10 hover:text-white"}`}
          >
            {t.layouts[mode]}
          </button>
        ))}
      </div>
      <p
        id={`${id}-hint`}
        aria-live="polite"
        className="mb-5 min-h-10 text-center text-xs leading-5 text-[#bfc3b2]"
      >
        {t.hints[layout]}
      </p>
      <div className="mx-auto max-w-[320px] overflow-hidden rounded-[24px] border border-white/10 bg-[#14170f] shadow-[0_16px_40px_#0003]">
        <div
          tabIndex={0}
          role="region"
          aria-label={t.label}
          className="h-[440px] overflow-y-auto overscroll-contain px-4 py-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f2d456] sm:h-[480px]"
        >
          <div
            className="mx-auto grid size-11 place-items-center rounded-full bg-[#32382a] text-lg font-medium"
            aria-hidden="true"
          >
            L
          </div>
          <p className="mt-3 text-center text-lg font-semibold tracking-tight">
            {t.profile}
          </p>
          <p className="mx-auto mb-6 mt-1 max-w-[24ch] text-center text-xs leading-5 text-[#bfc3b2]">
            {t.bio}
          </p>
          <div
            data-demo-layout={layout}
            className={
              layout === "grid"
                ? "grid grid-cols-2 items-stretch gap-3"
                : "flex flex-col gap-3"
            }
          >
            {t.products.map((title, index) => (
              <ProductCardView
                key={title}
                title={title}
                merchant={index === 1 ? "SHEIN" : "Shopee"}
                images={[`/images/product-demo/${images[index]}.svg`]}
                layout={layout}
                labels={t}
                buttonStyle={{
                  backgroundColor: "#f2d456",
                  color: "#171a11",
                  borderRadius: "8px",
                }}
              />
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-5 text-center text-xs leading-5 text-[#bfc3b2]">
        {t.caption}
      </figcaption>
    </figure>
  );
}
