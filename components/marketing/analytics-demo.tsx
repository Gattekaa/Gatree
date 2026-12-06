"use client";

import { KPICard } from "@/components/analytics/kpi-card";
import { Eye, MousePointerClick, TrendingUp, Users } from "lucide-react";
import { useId, useState } from "react";

// Public illustration fixtures; no account data, network or charting runtime.
const DAILY_VIEWS = [140, 165, 150, 180, 210, 180, 215];
const TOTALS = { views: 1240, visitors: 680, clicks: 420 };
const COPY = {
  pt: {
    title: "Analytics",
    views: "Views",
    visitors: "Visitantes",
    clicks: "Cliques",
    chart: "Visualizações ao longo do tempo",
    peak: "Pico",
    previous: "vs 0 anterior",
    currentPeriod: "Período atual",
    previousPeriod: "Período anterior",
    sample: "Dados de demonstração",
    profile: "Perfil de exemplo",
    period: "Período de exemplo: 7 dias",
    today: "Hoje",
    peakStat: "215 views em 07/01",
  },
  en: {
    title: "Analytics",
    views: "Views",
    visitors: "Visitors",
    clicks: "Clicks",
    chart: "Views over time",
    peak: "Peak",
    previous: "vs 0 previous",
    currentPeriod: "Current period",
    previousPeriod: "Previous period",
    sample: "Sample data",
    profile: "Sample profile",
    period: "Example period: 7 days",
    today: "Today",
    peakStat: "215 views on 07/01",
  },
};

function DemoViewsChart({
  english,
  compact,
}: {
  english: boolean;
  compact: boolean;
}) {
  const t = COPY[english ? "en" : "pt"];
  const locale = english ? "en-US" : "pt-BR";
  const gradient = useId().replace(/:/g, "");
  const [active, setActive] = useState<number | null>(null);
  const height = compact ? 100 : 240;
  const baseline = height - 10;
  const points = DAILY_VIEWS.map((count, index) => ({
    x: index * 100,
    y: baseline - (count / 250) * (height - 20),
  }));
  const line = points.reduce((path, point, index) => {
    if (!index) return `M${point.x},${point.y}`;
    const previous = points[index - 1];
    const middle = (previous.x + point.x) / 2;
    return `${path} C${middle},${previous.y} ${middle},${point.y} ${point.x},${point.y}`;
  }, "");
  const date = (index: number) =>
    english ? `Jan ${index + 1}, 2026` : `${index + 1} de janeiro de 2026`;

  return (
    <div
      className={`border border-hairline bg-surface-1 ${compact ? "rounded-2xl p-3" : "rounded-3xl p-5 sm:p-6"}`}
    >
      <div
        className={`flex flex-col sm:flex-row sm:items-start sm:justify-between ${compact ? "mb-3 gap-2" : "mb-6 gap-4"}`}
      >
        <div>
          <h2 className="text-sm font-semibold leading-[1.5] text-ink">
            {t.chart}
          </h2>
          <div className="mt-1 flex items-baseline gap-3">
            <span
              className={`font-semibold tabular-nums text-ink ${compact ? "" : "text-2xl tracking-[-.035em]"}`}
            >
              {TOTALS.views.toLocaleString(locale)}
            </span>
            <span className="text-xs leading-[1.5] tabular-nums text-ink-tertiary">
              {t.previous}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-primary/20 bg-product-accent/5 px-3 py-2">
          <p className="text-xs leading-[1.5] text-ink-subtle">{t.peak}</p>
          <p className="text-sm font-medium leading-[1.5] text-primary">
            {t.peakStat}
          </p>
        </div>
      </div>
      <div
        role="group"
        aria-label={`${t.chart} — ${t.sample}`}
        className="flex gap-2 text-[10px] tabular-nums text-ink-tertiary"
      >
        <div
          aria-hidden="true"
          className={`relative w-7 shrink-0 ${compact ? "h-[100px]" : "h-[240px]"}`}
        >
          <span className="absolute top-0 right-0">250</span>
          <span className="absolute top-1/2 right-0 -translate-y-1/2">125</span>
          <span className="absolute right-0 bottom-0">0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative">
            <svg
              aria-hidden="true"
              viewBox={`0 0 600 ${height}`}
              preserveAspectRatio="none"
              className={`block w-full overflow-visible ${compact ? "h-[100px]" : "h-[240px]"}`}
            >
              <defs>
                <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-primary)"
                    stopOpacity=".2"
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--color-primary)"
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>
              {[10, height / 2, baseline].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2="600"
                  y1={y}
                  y2={y}
                  stroke="var(--color-hairline)"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path
                d={`${line} L600,${baseline} L0,${baseline} Z`}
                fill={`url(#${gradient})`}
              />
              <line
                x1="0"
                x2="600"
                y1={baseline}
                y2={baseline}
                stroke="var(--color-ink-tertiary)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={line}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
              {active !== null && (
                <circle
                  cx={points[active].x}
                  cy={points[active].y}
                  r="4"
                  fill="var(--color-primary)"
                  stroke="var(--color-surface-1)"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
            <div className="absolute inset-0 grid grid-cols-7">
              {DAILY_VIEWS.map((count, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`${date(index)}: ${count} ${t.views}; ${t.previousPeriod}: 0`}
                  onMouseEnter={() => setActive(index)}
                  onMouseLeave={(event) => {
                    if (document.activeElement !== event.currentTarget)
                      setActive(null);
                  }}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(index)}
                  className="min-w-0 rounded-sm bg-transparent outline-none focus-visible:bg-product-accent/5 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
                />
              ))}
            </div>
            {active !== null && (
              <div
                role="tooltip"
                className="pointer-events-none absolute top-2 z-10 min-w-[144px] -translate-x-1/2 rounded-xl border border-hairline-strong bg-surface-2 px-3 py-2 text-xs text-ink shadow-sm"
                style={{
                  left: `clamp(76px, ${(active / 6) * 100}%, calc(100% - 76px))`,
                }}
              >
                <p className="mb-1 text-ink-subtle">{date(active)}</p>
                <p>
                  {t.currentPeriod}: {DAILY_VIEWS[active]}
                </p>
                <p className="text-ink-tertiary">{t.previousPeriod}: 0</p>
              </div>
            )}
          </div>
          <div
            aria-hidden="true"
            className="mt-1 flex h-4 items-start justify-between text-[10px]"
          >
            {DAILY_VIEWS.map((_, index) => (
              <span key={index}>{String(index + 1).padStart(2, "0")}/01</span>
            ))}
          </div>
        </div>
      </div>
      {!compact && (
        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-ink-subtle">
          <span className="flex items-center gap-2">
            <i
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full bg-product-accent"
            />
            {t.currentPeriod}
          </span>
          <span className="flex items-center gap-2">
            <i
              aria-hidden="true"
              className="h-0.5 w-4 border-t border-dashed border-ink-tertiary"
            />
            {t.previousPeriod}
          </span>
        </div>
      )}
    </div>
  );
}

export function AnalyticsDemo({
  english,
  compact = false,
}: {
  english: boolean;
  compact?: boolean;
}) {
  const t = COPY[english ? "en" : "pt"];
  const locale = english ? "en-US" : "pt-BR";
  const metrics = [
    { title: t.views, value: TOTALS.views, icon: Eye },
    { title: t.visitors, value: TOTALS.visitors, icon: Users },
    { title: t.clicks, value: TOTALS.clicks, icon: MousePointerClick },
    {
      title: "CTR",
      value: (TOTALS.clicks / TOTALS.views) * 100,
      icon: TrendingUp,
    },
  ];
  return (
    <div
      role="group"
      aria-label={
        english
          ? "Analytics example with sample data"
          : "Exemplo de analytics com dados de demonstração"
      }
      className={`product-route w-full max-w-[976px] min-w-0 overflow-hidden rounded-[16px] border border-hairline-strong bg-canvas font-sans text-ink ${compact ? "p-3" : "p-4 sm:p-6"}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b border-hairline ${compact ? "mb-2 pb-2" : "mb-5 pb-5"}`}
      >
        {!compact && (
          <div>
            <p className="text-[18px] font-semibold tracking-[-.025em]">
              {t.profile}
            </p>
            <p className="mt-1 text-xs text-ink-subtle">
              {t.sample} ·{" "}
              {english ? "January 1–7, 2026" : "1–7 de janeiro de 2026"}
            </p>
          </div>
        )}
        {compact && <p className="text-sm font-medium">{t.title}</p>}
        <span className="rounded-full border border-primary/30 bg-product-accent/10 px-3 py-1.5 text-xs font-medium text-primary">
          {t.sample}
        </span>
      </div>
      {!compact && (
        <div className="mb-5 flex justify-end" aria-label={t.period}>
          <ul className="flex list-none items-center gap-1 rounded-[6px] border border-hairline bg-surface-1 p-1 text-xs font-medium">
            {[t.today, "7d", "30d", "90d"].map((period) => (
              <li key={period}>
                <span
                  aria-current={period === "7d" ? "true" : undefined}
                  className={`block rounded-[3px] px-3 py-2 ${period === "7d" ? "bg-product-accent text-on-primary" : "text-ink-subtle"}`}
                >
                  {period}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div
        className={`grid grid-cols-2 ${compact ? "mb-2 gap-2 md:grid-cols-4 [&>div]:p-3 [&>div>div>div:first-child]:space-y-2 [&>div>div>div:first-child>div>span]:text-[24px] [&>div>div>div:last-child]:size-7" : "mb-5 gap-3 xl:grid-cols-4"}`}
      >
        {metrics.map((metric) => (
          <KPICard
            key={metric.title}
            title={metric.title}
            value={
              metric.title === "CTR"
                ? `${metric.value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
                : metric.value.toLocaleString(locale)
            }
            currentNumeric={metric.value}
            previousValue={0}
            icon={metric.icon}
          />
        ))}
      </div>
      <div className={compact ? "hidden sm:block" : undefined}>
        <DemoViewsChart english={english} compact={compact} />
      </div>
    </div>
  );
}
