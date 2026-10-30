"use client";

import {
  deleteAffiliateDraft,
  publishAffiliateDraft,
  saveAffiliateDraft,
} from "@/actions/affiliate";
import {
  affiliateDraftSchema,
  merchantName,
  productCaptureSchema,
  type AffiliateDraftData,
} from "@/lib/affiliate-product";
import extensionVersion from "@/public/downloads/gatree-capture-version.json";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  Puzzle,
  FileImage,
  Loader2,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AffiliateDraftRowSkeleton, AffiliateReviewSkeleton } from "./loading";
import { PhotoPicker } from "./photo-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Draft = { id: string; data: AffiliateDraftData };
type Tree = { id: string; title: string; slug: string };
type Labels = Dictionary["affiliates"];
export function AffiliateWorkspace({
  drafts,
  trees,
  captureId,
  translations: t,
  locale,
}: {
  drafts: Draft[];
  trees: Tree[];
  captureId: string | null;
  translations: Labels;
  locale: string;
}) {
  const router = useRouter();
  const hasIncomingCapture = !!captureId && /^[0-9a-f-]{36}$/i.test(captureId);
  const [items, setItems] = useState(drafts);
  const [selected, setSelected] = useState<string | null>(() =>
    drafts.some((d) => d.id === captureId) ? captureId : drafts[0]?.id || null,
  );
  const [status, setStatus] = useState(
    hasIncomingCapture && !drafts.some((d) => d.id === captureId)
      ? t.receiving
      : "",
  );
  const [captureLoading, setCaptureLoading] = useState(
    () => hasIncomingCapture && !drafts.some((draft) => draft.id === captureId),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const receiving = useRef(false);
  const reviewRef = useRef<HTMLDivElement>(null);
  const incomingCapture = useRef(hasIncomingCapture ? captureId : null);
  const focusedCapture = useRef<string | null>(null);
  const prefix = locale === "en" ? "/en" : "";
  useEffect(() => {
    if (!captureId || !/^[0-9a-f-]{36}$/i.test(captureId)) return;
    incomingCapture.current = captureId;
    if (drafts.some((draft) => draft.id === captureId)) {
      // A restored, account-owned draft no longer needs the browser payload.
      window.postMessage(
        { channel: "gatree-capture-v1", type: "SAVED", id: captureId },
        window.location.origin,
      );
      router.replace(`${prefix}/affiliates`, { scroll: false });
      return;
    }
    let done = false;
    const request = () =>
      window.postMessage(
        { channel: "gatree-capture-v1", type: "REQUEST", id: captureId },
        window.location.origin,
      );
    const onMessage = async (event: MessageEvent) => {
      if (
        done ||
        receiving.current ||
        event.source !== window ||
        event.origin !== window.location.origin ||
        event.data?.channel !== "gatree-capture-v1" ||
        event.data.type !== "CAPTURE" ||
        event.data.id !== captureId
      )
        return;
      if (
        !event.data.capture ||
        JSON.stringify(event.data.capture).length > 24000
      )
        return;
      const result = productCaptureSchema.safeParse(event.data.capture);
      if (!result.success) {
        setCaptureLoading(false);
        setStatus("");
        setError(t.invalidCapture);
        return;
      }
      receiving.current = true;
      setCaptureLoading(true);
      setStatus(t.receiving);
      setError("");
      setBusy(true);
      try {
        const data = {
          capture: result.data,
          destinationUrl: result.data.sourceUrl,
        };
        const saved = await saveAffiliateDraft(captureId, data, true);
        if ("error" in saved) throw Error(saved.error);
        done = true;
        // An existing saved draft must retain the user's edits after a reload or a duplicate delivery.
        setItems((previous) =>
          previous.some((draft) => draft.id === captureId)
            ? previous
            : [{ id: captureId, data }, ...previous],
        );
        setSelected(captureId);
        setCaptureLoading(false);
        setStatus(t.received);
        setError("");
        window.postMessage(
          { channel: "gatree-capture-v1", type: "SAVED", id: captureId },
          window.location.origin,
        );
        router.replace(`${prefix}/affiliates`, { scroll: false });
      } catch {
        setCaptureLoading(false);
        setStatus("");
        setError(t.saveError);
      } finally {
        receiving.current = false;
        setBusy(false);
      }
    };
    window.addEventListener("message", onMessage);
    request();
    const interval = window.setInterval(request, 1000);
    const timeout = window.setTimeout(() => {
      window.clearInterval(interval);
      if (!done && !receiving.current) {
        setCaptureLoading(false);
        setStatus(t.transferHelp);
      }
    }, 15000);
    return () => {
      done = true;
      window.removeEventListener("message", onMessage);
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [
    captureId,
    drafts,
    prefix,
    router,
    t.invalidCapture,
    t.received,
    t.receiving,
    t.saveError,
    t.transferHelp,
  ]);

  async function remove(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await deleteAffiliateDraft(id);
      if ("error" in result) throw Error(result.error);
      setItems((previous) => previous.filter((draft) => draft.id !== id));
      if (selected === id) setSelected(null);
      setDeleting(null);
    } catch {
      setError(t.saveError);
    } finally {
      setBusy(false);
    }
  }
  const active = items.find((draft) => draft.id === selected);
  useEffect(() => {
    const id = incomingCapture.current;
    if (
      !id ||
      captureLoading ||
      active?.id !== id ||
      focusedCapture.current === id
    )
      return;
    focusedCapture.current = id;
    const review = reviewRef.current;
    review?.focus({ preventScroll: true });
    review?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [captureLoading, active?.id]);
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 text-xs font-medium text-primary">
            Shopee / SHEIN
          </p>
          <h1 className="text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
            {t.title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-subtle">
            {t.subtitle}
          </p>
        </div>
        <a
          href="/downloads/gatree-capture.zip"
          download
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-product-accent px-5 font-semibold text-on-primary transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <ArrowDownToLine aria-hidden className="size-4" />
          {t.download}
        </a>
      </header>
      <details className="rounded-3xl border border-hairline bg-surface-1 px-5 py-4 sm:px-7">
        <summary className="flex min-h-8 cursor-pointer items-center gap-3 font-medium">
          <Puzzle aria-hidden className="size-5 text-primary" />
          {t.installTitle}
          <span className="ml-auto text-xs text-ink-tertiary">
            v{extensionVersion.version}
          </span>
        </summary>
        <div className="mt-5 grid gap-6 border-t border-hairline pt-5 md:grid-cols-2">
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-7 text-ink-subtle">
            {t.installSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div>
            <p className="text-sm leading-7 text-ink-subtle">{t.privacy}</p>
            <p className="mt-3 text-sm leading-7 text-ink-subtle">
              {t.affiliateNotice}
            </p>
          </div>
        </div>
      </details>
      <div aria-live="polite">
        {status && (
          <p className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink-subtle">
            {captureLoading && (
              <Loader2
                aria-hidden
                className="size-4 shrink-0 motion-safe:animate-spin text-primary"
              />
            )}
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-error">
            {error}
          </p>
        )}
      </div>
      <div
        aria-busy={captureLoading}
        className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(230px,.7fr)]"
      >
        <div
          ref={reviewRef}
          tabIndex={-1}
          role="region"
          aria-label={t.reviewTitle}
          className="min-w-0 scroll-mt-24 focus:outline-none"
        >
          {captureLoading ? (
            <AffiliateReviewSkeleton label={t.receiving} />
          ) : active ? (
            <DraftReview
              key={active.id}
              draft={active}
              trees={trees}
              t={t}
              prefix={prefix}
              onSaved={(data) =>
                setItems((previous) =>
                  previous.map((item) =>
                    item.id === active.id ? { ...item, data } : item,
                  ),
                )
              }
            />
          ) : (
            <section className="flex min-h-96 flex-col items-start justify-center rounded-3xl border border-dashed border-hairline-strong px-7 py-12 sm:px-12">
              <FileImage aria-hidden className="mb-6 size-9 text-primary" />
              <h2 className="max-w-sm text-2xl font-semibold tracking-tight">
                {t.emptyTitle}
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-ink-subtle">
                {t.emptyDescription}
              </p>
              <p className="mt-6 text-xs text-ink-tertiary">{t.draftNotice}</p>
            </section>
          )}
        </div>
        <section
          aria-label={t.drafts}
          className="rounded-3xl border border-hairline bg-surface-1 p-5 xl:sticky xl:top-24 xl:max-h-[75dvh] xl:overflow-y-auto"
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold">{t.drafts}</h2>
            <span className="text-xs tabular-nums text-ink-tertiary">
              {items.length}
            </span>
          </div>
          {captureLoading && (
            <div className="mb-3">
              <AffiliateDraftRowSkeleton />
            </div>
          )}
          {items.length ? (
            <ul className="space-y-3">
              {items.map((draft) => (
                <li
                  key={draft.id}
                  className={`rounded-2xl border p-3 ${selected === draft.id ? "border-primary/60 bg-product-accent/5" : "border-hairline"}`}
                >
                  <button
                    type="button"
                    disabled={busy || captureLoading}
                    onClick={() => {
                      setSelected(draft.id);
                      setError("");
                    }}
                    className="flex min-h-12 w-full gap-3 text-left focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-primary">
                      <ShoppingBag aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-ink-tertiary">
                        {merchantName[draft.data.capture.merchant]}
                      </span>
                      <span className="line-clamp-2 text-sm font-medium">
                        {draft.data.capture.title}
                      </span>
                    </span>
                  </button>
                  {deleting === draft.id ? (
                    <div className="mt-3 space-y-2 border-t border-hairline pt-3">
                      <p className="text-xs text-ink-subtle">
                        {t.deleteConfirm}
                      </p>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => remove(draft.id)}
                          className="min-h-11 text-xs text-error"
                        >
                          {t.delete}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleting(null)}
                          className="min-h-11 text-xs text-ink-subtle"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDeleting(draft.id)}
                      className="mt-2 inline-flex min-h-11 items-center gap-2 text-xs text-ink-tertiary hover:text-error"
                    >
                      <Trash2 aria-hidden className="size-3.5" />
                      {t.delete}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : !captureLoading ? (
            <p className="text-sm leading-7 text-ink-tertiary">{t.emptyList}</p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
function DraftReview({
  draft,
  trees,
  t,
  prefix,
  onSaved,
}: {
  draft: Draft;
  trees: Tree[];
  t: Labels;
  prefix: string;
  onSaved: (data: AffiliateDraftData) => void;
}) {
  const [title, setTitle] = useState(draft.data.capture.title);
  const [destination, setDestination] = useState(draft.data.destinationUrl);
  const [images, setImages] = useState(draft.data.capture.images);
  const [tree, setTree] = useState(trees[0]?.id || "");
  const treeSelectId = useId();
  const [operation, setOperation] = useState<"save" | "publish" | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [published, setPublished] = useState<{ slug: string } | null>(null);
  const [originalImages] = useState(draft.data.capture.images);
  const availableImages = [
    ...new Set([...originalImages, ...draft.data.capture.images]),
  ];
  const field =
    "min-h-12 w-full rounded-xl border border-hairline-strong bg-canvas px-4 py-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-primary";
  async function submit(publish: boolean) {
    const parsed = affiliateDraftSchema.safeParse({
      capture: { ...draft.data.capture, title, images },
      destinationUrl: destination,
    });
    if (!parsed.success || (publish && !tree)) {
      setError(t.invalidForm);
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    setOperation(publish ? "publish" : "save");
    try {
      if (publish) {
        const result = await publishAffiliateDraft(draft.id, tree, parsed.data);
        if ("error" in result) throw Error(result.error);
        setPublished({ slug: result.slug });
      } else {
        const result = await saveAffiliateDraft(draft.id, parsed.data);
        if ("error" in result) throw Error(result.error);
        onSaved(parsed.data);
        setSaved(true);
      }
    } catch {
      setError(t.saveError);
    } finally {
      setBusy(false);
      setOperation(null);
    }
  }
  if (published)
    return (
      <section className="rounded-3xl border border-primary/30 bg-surface-1 p-8">
        <Check aria-hidden className="mb-5 size-9 text-primary" />
        <h2 className="text-2xl font-semibold tracking-tight">{t.published}</h2>
        <p className="mt-3 text-sm leading-7 text-ink-subtle">
          {t.publishedDescription}
        </p>
        <div className="mt-6 flex flex-wrap gap-5">
          <Link
            href={`${prefix}/editor/${published.slug}`}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-product-accent px-5 font-medium text-on-primary"
          >
            {t.openEditor}
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
          <Link
            href={`${prefix}/${published.slug}`}
            target="_blank"
            className="inline-flex min-h-12 items-center gap-2 text-sm"
          >
            {t.viewTree}
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </div>
      </section>
    );
  return (
    <section className="rounded-3xl border border-hairline bg-surface-1 p-5 sm:p-7">
      <header className="mb-6 border-b border-hairline pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-tertiary">
            {merchantName[draft.data.capture.merchant]} · {t.draft}
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-product-accent/10 px-3 py-1.5 text-xs text-primary">
            <Check aria-hidden className="size-3.5" />
            {t.receivedBadge}
          </span>
        </div>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">
          {t.reviewTitle}
        </h2>
        <p className="mt-2 text-sm leading-7 text-ink-subtle">
          {t.draftNotice}
        </p>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(true);
        }}
        className="space-y-6"
      >
        <fieldset
          disabled={busy}
          className="grid min-w-0 gap-6 disabled:opacity-60 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]"
        >
          <div className="min-w-0 space-y-4">
            <PhotoPicker
              images={availableImages}
              selected={images}
              onChange={(value) => {
                setImages(value);
                setSaved(false);
              }}
              labels={t}
            />

            <details className="border-t border-hairline pt-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-xs text-ink-tertiary">
                {t.source}
              </summary>
              <a
                href={draft.data.capture.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block break-all pb-2 text-xs leading-6 text-ink-subtle underline underline-offset-4"
              >
                {draft.data.capture.sourceUrl}
              </a>
            </details>
          </div>
          <div className="min-w-0 space-y-5">
            <label className="block space-y-2">
              <span className="text-sm font-medium">{t.productTitle}</span>
              <input
                required
                maxLength={100}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setSaved(false);
                }}
                className={field}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">{t.destinationLabel}</span>
              <input
                required
                type="url"
                maxLength={4096}
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  setSaved(false);
                }}
                className={field}
              />
              <span className="block text-xs leading-6 text-ink-tertiary">
                {t.destinationHint}
              </span>
            </label>
            <div className="space-y-2">
              <label
                htmlFor={treeSelectId}
                className="block text-sm font-medium"
              >
                {t.treeLabel}
              </label>
              <Select
                required
                value={tree}
                onValueChange={setTree}
                disabled={busy || !trees.length}
              >
                <SelectTrigger
                  id={treeSelectId}
                  className={`${field} min-w-0 text-left`}
                >
                  <SelectValue placeholder={t.noTrees} />
                </SelectTrigger>
                <SelectContent
                  className="product-route w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]"
                  align="start"
                >
                  {trees.map((item) => (
                    <SelectItem
                      key={item.id}
                      value={item.id}
                      className="[&>span:last-child]:min-w-0"
                      textValue={`${item.title} /${item.slug}`}
                    >
                      <span className="block truncate">
                        {item.title} /{item.slug}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!trees.length && (
              <Link
                href={`${prefix}/dashboard`}
                className="inline-flex min-h-11 items-center gap-2 text-primary"
              >
                {t.createTree}
                <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            )}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="text-sm text-primary">
            {t.saved}
          </p>
        )}
        <div className="flex flex-wrap gap-3 border-t border-hairline pt-6">
          <button
            type="submit"
            disabled={busy || !trees.length}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-product-accent px-6 font-semibold text-on-primary transition-opacity hover:opacity-85 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            {busy && operation === "publish" && (
              <Loader2
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
            )}
            {t.publish}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => submit(false)}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-hairline-strong px-5 text-sm font-medium transition-colors hover:bg-surface-2 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
          >
            {busy && operation === "save" && (
              <Loader2
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
            )}
            {t.saveDraft}
          </button>
        </div>
      </form>
    </section>
  );
}
