import { Skeleton } from "@/components/ui/skeleton";

function Placeholder({ className }: { className: string }) {
  return (
    <Skeleton
      className={`rounded-lg motion-reduce:animate-none ${className}`}
    />
  );
}

export function AffiliateDraftRowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex gap-3 rounded-2xl border border-hairline p-3"
    >
      <Placeholder className="size-11 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2 py-1">
        <Placeholder className="h-3 w-16" />
        <Placeholder className="h-4 w-full" />
        <Placeholder className="h-3 w-2/3" />
      </div>
    </div>
  );
}

export function AffiliateReviewSkeleton({ label }: { label: string }) {
  return (
    <section
      aria-busy="true"
      aria-label={label}
      data-affiliate-review-loading
      className="rounded-3xl border border-hairline bg-surface-1 p-5 sm:p-7"
    >
      <div aria-hidden="true">
        <div className="mb-7 space-y-3 border-b border-hairline pb-6">
          <Placeholder className="h-3 w-28" />
          <Placeholder className="h-7 w-3/4 max-w-72" />
          <Placeholder className="h-4 w-full max-w-96" />
        </div>
        <div className="space-y-6">
          <div className="space-y-3">
            <Placeholder className="h-3 w-28" />
            <Placeholder className="h-12 w-full rounded-xl" />
          </div>
          <div className="space-y-3">
            <Placeholder className="h-3 w-44" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <Placeholder
                  key={index}
                  className="aspect-square rounded-2xl"
                />
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <Placeholder className="h-3 w-48" />
            <Placeholder className="h-12 w-full rounded-xl" />
            <Placeholder className="h-3 w-4/5" />
          </div>
          <Placeholder className="h-20 w-full rounded-2xl" />
          <div className="space-y-3">
            <Placeholder className="h-3 w-28" />
            <Placeholder className="h-12 w-full rounded-xl" />
          </div>
          <div className="flex gap-3 border-t border-hairline pt-6">
            <Placeholder className="h-12 w-44 rounded-full" />
            <Placeholder className="h-12 w-36 rounded-full" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function AffiliatesPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" data-affiliate-page-loading className="space-y-8">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div
        aria-hidden="true"
        className="flex flex-wrap items-end justify-between gap-5"
      >
        <div className="w-full max-w-2xl space-y-4">
          <Placeholder className="h-3 w-28" />
          <Placeholder className="h-10 w-44" />
          <Placeholder className="h-4 w-full" />
        </div>
        <Placeholder className="h-12 w-44 rounded-full" />
      </div>
      <div
        aria-hidden="true"
        className="flex h-16 items-center rounded-3xl border border-hairline bg-surface-1 px-5"
      >
        <Placeholder className="h-4 w-56" />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(230px,.7fr)_minmax(0,1.8fr)]">
        <div
          aria-hidden="true"
          className="space-y-5 rounded-3xl border border-hairline bg-surface-1 p-5"
        >
          <Placeholder className="h-4 w-32" />
          <AffiliateDraftRowSkeleton />
          <AffiliateDraftRowSkeleton />
        </div>
        <AffiliateReviewSkeleton label={label} />
      </div>
    </div>
  );
}
