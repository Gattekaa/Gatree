"use client";

import { PRODUCT_LAYOUTS, type ProductLayout } from "@/lib/product-layout";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Check } from "lucide-react";
import { useId } from "react";

function LayoutDiagram({ layout }: { layout: ProductLayout }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-32 items-center justify-center rounded-xl bg-canvas p-4"
    >
      <span
        className={`block w-full max-w-40 ${layout === "grid" ? "grid grid-cols-2 gap-2" : "space-y-2"}`}
      >
        {(layout === "list" ? [0] : [0, 1]).map((index) =>
          layout === "compact" ? (
            <span
              key={index}
              className="flex h-8 items-center gap-2 overflow-hidden rounded-md border border-hairline-strong"
            >
              <span className="h-full w-8 shrink-0 bg-primary/20" />
              <span className="h-1.5 w-1/2 rounded bg-ink-tertiary/40" />
            </span>
          ) : (
            <span
              key={index}
              className="block overflow-hidden rounded-md border border-hairline-strong"
            >
              <span
                className={`block ${layout === "grid" ? "h-10" : "h-12"} bg-primary/20`}
              />
              <span className="block space-y-1.5 p-2">
                <span className="block h-1.5 w-3/4 rounded bg-ink-tertiary/40" />
                <span className="block h-2.5 rounded bg-primary/40" />
              </span>
            </span>
          ),
        )}
      </span>
    </span>
  );
}
export function ProductLayoutPicker({
  value,
  onChange,
  translations: t,
}: {
  value: ProductLayout;
  onChange: (value: ProductLayout) => void;
  translations: Dictionary["appearance"]["products"];
}) {
  const name = useId();
  return (
    <fieldset className="space-y-6">
      <legend className="sr-only">{t.title}</legend>
      <p className="max-w-xl text-sm leading-7 text-ink-subtle">
        {t.description}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {PRODUCT_LAYOUTS.map((layout) => (
          <label key={layout} className="relative block cursor-pointer">
            <input
              type="radio"
              name={name}
              value={layout}
              checked={value === layout}
              onChange={() => onChange(layout)}
              className="peer sr-only"
            />
            <span className="block h-full rounded-2xl border border-hairline-strong p-3 transition-colors hover:bg-surface-2 peer-checked:border-primary peer-checked:bg-product-accent/5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary">
              <LayoutDiagram layout={layout} />
              <span className="mt-4 flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                {t[layout]}
                {value === layout && (
                  <Check aria-hidden className="size-4 text-primary" />
                )}
              </span>
              <span className="mt-2 block text-xs leading-6 text-ink-tertiary">
                {t[`${layout}Hint`]}
              </span>
            </span>
          </label>
        ))}
      </div>
      <p className="rounded-2xl bg-surface-2 p-4 text-xs leading-6 text-ink-subtle">
        {t.orderHint}
      </p>
    </fieldset>
  );
}
