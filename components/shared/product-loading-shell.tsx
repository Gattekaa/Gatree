import { GatreeLogo } from "@/components/shared/logo";
import { Skeleton } from "@/components/ui/skeleton";

export function ProductLoadingShell({
  label,
  fontClassName,
}: {
  label: string;
  fontClassName: string;
}) {
  return (
    <div
      aria-busy="true"
      data-product-shell-loading
      className={`product-route min-h-dvh bg-canvas font-sans text-sm text-ink ${fontClassName}`}
    >
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true">
        <aside className="fixed inset-y-4 left-4 hidden w-60 flex-col rounded-3xl border border-hairline bg-surface-1 p-5 lg:flex">
          <div className="mb-10 flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <span className="text-primary">
              <GatreeLogo />
            </span>
            Gatree
          </div>
          <div className="space-y-4">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton
                key={index}
                className="h-12 w-full rounded-full motion-reduce:animate-none"
              />
            ))}
          </div>
          <Skeleton className="mt-auto h-14 w-full rounded-2xl motion-reduce:animate-none" />
        </aside>
        <div className="lg:ml-[272px]">
          <div className="mx-4 mt-3 flex h-16 items-center justify-between rounded-full border border-hairline bg-surface-1 px-5 md:mx-6 lg:mx-8 lg:mt-4">
            <Skeleton className="h-4 w-28 rounded-lg motion-reduce:animate-none" />
            <Skeleton className="size-9 rounded-full motion-reduce:animate-none" />
          </div>
          <div className="mx-auto max-w-[1600px] space-y-8 px-4 pt-7 pb-10 md:px-6 md:pt-9 lg:px-8 lg:pt-10">
            <div className="space-y-4">
              <Skeleton className="h-9 w-44 rounded-lg motion-reduce:animate-none" />
              <Skeleton className="h-4 w-full max-w-xl rounded-lg motion-reduce:animate-none" />
            </div>
            <div className="min-h-96 space-y-7 rounded-3xl border border-hairline bg-surface-1 p-6 sm:p-8">
              <Skeleton className="h-6 w-1/3 rounded-lg motion-reduce:animate-none" />
              <Skeleton className="h-14 w-full rounded-xl motion-reduce:animate-none" />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                  <Skeleton
                    key={index}
                    className="aspect-square max-h-40 rounded-2xl motion-reduce:animate-none"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
