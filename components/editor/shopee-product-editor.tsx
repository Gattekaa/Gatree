"use client";

import { useDebounce } from "@/hooks/use-debounce";
import { useQuery } from "@tanstack/react-query";
import { normalizeShopeeUrl, type ShopeeProductMetadata } from "@/lib/shopee";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Check, Loader2, RefreshCw } from "lucide-react";
import { useEffect } from "react";

type Copy = Dictionary["editor"]["linkForm"]["shopee"];

export function ShopeeProductEditor({
  url,
  images,
  selected,
  onImport,
  onSelect,
  translations: t,
}: {
  url: string;
  images: string[];
  selected: string;
  onImport: (product: ShopeeProductMetadata) => void;
  onSelect: (image: string) => void;
  translations: Copy;
}) {
  const source = normalizeShopeeUrl(useDebounce(url, 650));
  const query = useQuery({
    queryKey: ["shopee-preview", source],
    enabled: !!source,
    retry: false,
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/products/shopee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: source }),
        signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "IMAGE_UNAVAILABLE");
      return result as ShopeeProductMetadata;
    },
  });
  useEffect(() => {
    if (query.data) onImport(query.data);
  }, [query.data, onImport]);
  return (
    <section
      className="space-y-3 rounded-2xl border border-hairline bg-surface-2 p-4"
      aria-label={t.details}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink">{t.details}</p>
        <button
          type="button"
          disabled={!source || query.isFetching}
          onClick={() => void query.refetch()}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline px-3 text-xs text-ink-subtle hover:bg-surface-3 disabled:opacity-50"
        >
          {query.isFetching ? (
            <Loader2 aria-hidden className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw aria-hidden className="size-3.5" />
          )}
          {t.retry}
        </button>
      </div>
      <p className="text-xs leading-relaxed text-ink-tertiary">
        {t.affiliateHint}
      </p>
      {!source && <p className="text-xs text-ink-subtle">{t.pasteHint}</p>}
      {query.isFetching && (
        <p role="status" className="text-xs text-ink-subtle">
          {t.loading}
        </p>
      )}
      {query.isError && (
        <p role="status" className="text-xs text-ink-subtle">
          {["RATE_LIMITED", "SHOPEE_API_RATE_LIMITED"].includes(
            query.error.message,
          )
            ? t.rateLimit
            : query.error.message === "SHOPEE_API_NOT_CONFIGURED"
              ? t.integrationPending
              : query.error.message === "SHOPEE_PRODUCT_NOT_FOUND"
                ? t.productNotFound
                : t.unavailable}
        </p>
      )}
      {!!images.length && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-ink">{t.chooseCover}</p>
          <div className="grid grid-cols-4 gap-2">
            {images.map((image, index) => (
              <button
                key={image}
                type="button"
                aria-label={`${t.photo} ${index + 1}`}
                aria-pressed={selected === image}
                onClick={() => onSelect(image)}
                className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected === image ? "border-primary" : "border-transparent"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-full object-contain"
                />
                {selected === image && (
                  <span className="absolute bottom-1 right-1 grid size-5 place-items-center rounded-full bg-product-accent text-on-primary">
                    <Check aria-hidden className="size-3" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
