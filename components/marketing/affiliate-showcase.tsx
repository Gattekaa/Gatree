import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { ProductLayoutDemo } from "./product-layout-demo";
import { MarketingReveal } from "./reveal";
import { ExtensionCaptureDemo } from "./extension-capture-demo";

export function AffiliateShowcase({
  content: t,
  localePath,
}: {
  content: Dictionary["marketing"]["campaign"]["affiliates"];
  localePath: string;
}) {
  return (
    <section
      id="affiliates"
      aria-labelledby="affiliate-heading"
      className="scroll-mt-28 px-5 py-24 sm:px-8 md:py-36 lg:px-10"
    >
      <div className="mx-auto grid max-w-[1120px] items-center gap-12 lg:grid-cols-[1.1fr_.9fr] lg:gap-24">
        <MarketingReveal>
          <p className="mb-5 text-sm font-medium text-marketing-accent-text">
            {t.eyebrow}
          </p>
          <h2
            id="affiliate-heading"
            className="max-w-[12ch] text-balance text-[clamp(2.5rem,5vw,4.6rem)] font-semibold leading-[1.04] tracking-[-.055em]"
          >
            {t.title}
          </h2>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-marketing-muted">
            {t.description}
          </p>
          <ol className="my-8 border-t border-marketing-border">
            {t.steps.map((step, index) => (
              <li
                key={step.title}
                className="flex gap-5 border-b border-marketing-border py-5"
              >
                <span
                  aria-hidden="true"
                  className="pt-1 text-xs tabular-nums text-marketing-accent-text"
                >
                  0{index + 1}
                </span>
                <div>
                  <h3 className="text-lg font-medium tracking-tight">
                    {step.title}
                  </h3>
                  <p className="mt-1 max-w-md text-sm leading-relaxed text-marketing-muted">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <Link
            href={`${localePath}/affiliates`}
            className="inline-flex min-h-12 items-center gap-3 rounded-full bg-marketing-accent px-6 py-3 text-sm font-semibold text-[#171a11] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-marketing-accent motion-reduce:transform-none"
          >
            {t.cta}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <p className="mt-4 max-w-lg text-xs leading-relaxed text-marketing-muted">
            {t.notice}
          </p>
        </MarketingReveal>
        <MarketingReveal>
          <ProductLayoutDemo content={t.demo} />
        </MarketingReveal>
      </div>
      <MarketingReveal className="mx-auto mt-16 max-w-[1120px] border-t border-marketing-border pt-12 md:mt-24 md:pt-16">
        <ExtensionCaptureDemo locale={localePath === "/en" ? "en" : "pt"} />
      </MarketingReveal>
    </section>
  );
}
