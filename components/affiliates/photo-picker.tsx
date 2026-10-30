"use client";

import { Check, ImageOff } from "lucide-react";
import { useState } from "react";

function Photo({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="grid aspect-square w-full place-content-center gap-2 bg-surface-2 p-2 text-xs text-ink-subtle">
      <ImageOff aria-hidden className="mx-auto size-5" />
      {alt}
    </span>
  ) : (
    // Merchant images are validated against exact CDN hosts before reaching this component.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      referrerPolicy="no-referrer"
      className="aspect-square w-full bg-white object-contain"
      loading="lazy"
    />
  );
}
export function PhotoPicker({
  images,
  selected,
  onChange,
  labels,
}: {
  images: string[];
  selected: string[];
  onChange: (images: string[]) => void;
  labels: {
    photo: string;
    cover: string;
    setCover: string;
    selectPhotos: string;
  };
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-sm font-medium">
        {labels.selectPhotos}
      </legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((src, index) => {
          const chosen = selected.includes(src),
            cover = selected[0] === src;
          return (
            <div
              key={src}
              className={`overflow-hidden rounded-2xl border ${chosen ? "border-primary" : "border-hairline"}`}
            >
              <label className="relative block cursor-pointer">
                <Photo src={src} alt={`${labels.photo} ${index + 1}`} />
                <input
                  type="checkbox"
                  aria-label={`${labels.photo} ${index + 1}`}
                  checked={chosen}
                  onChange={() =>
                    onChange(
                      chosen
                        ? selected.filter((image) => image !== src)
                        : [...selected, src].slice(0, 8),
                    )
                  }
                  className="absolute top-2 left-2 size-5 accent-primary"
                />
                {cover && (
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-product-accent px-2 py-1 text-xs font-semibold text-on-primary">
                    <Check aria-hidden className="size-3" />
                    {labels.cover}
                  </span>
                )}
              </label>
              <button
                type="button"
                disabled={!chosen || cover}
                onClick={() =>
                  onChange([src, ...selected.filter((image) => image !== src)])
                }
                className="min-h-11 w-full bg-surface-2 px-2 text-xs text-ink-subtle transition-colors hover:bg-surface-3 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
              >
                {cover ? labels.cover : labels.setCover}
              </button>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
