import "server-only";

import { db, databaseSchema } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { summarizeCities } from "@/lib/geolocation";
import type {
  CountryData,
  DeviceData,
  LocationData,
  Period,
  PeriodRange,
  ReferrerData,
  TimeSeriesData,
} from "@/types";
import {
  eachDayOfInterval,
  endOfDay,
  format,
  startOfDay,
  subDays,
} from "date-fns";

const analyticsTable = Prisma.raw(
  `"${databaseSchema.replaceAll('"', '""')}"."AnalyticsEvent"`,
);
let timezoneCache: { setting: string | undefined; zone: string } | undefined;
function serverTimezone() {
  if (!timezoneCache || timezoneCache.setting !== process.env.TZ) {
    timezoneCache = {
      setting: process.env.TZ,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }
  return timezoneCache.zone;
}
function within(range: PeriodRange) {
  return Prisma.sql`"createdAt" >= ${range.start.toISOString()}::timestamp
    AND "createdAt" <= ${range.end.toISOString()}::timestamp`;
}
function combinedRange(
  current: PeriodRange,
  previous: PeriodRange,
): PeriodRange {
  return {
    start: new Date(
      Math.min(current.start.getTime(), previous.start.getTime()),
    ),
    end: new Date(Math.max(current.end.getTime(), previous.end.getTime())),
  };
}

// One scan returns both view totals and the existing distinct-dimension metric.
// Grouping the tuple preserves the all-null group counted by Prisma groupBy.
export async function getVisitorStats(
  sourceType: string,
  sourceId: string,
  { current, previous }: ReturnType<typeof getPeriodRange>,
) {
  const [row] = await db.$queryRaw<
    {
      totalViews: bigint;
      totalViewsPrevious: bigint;
      uniqueVisitors: bigint;
      uniqueVisitorsPrevious: bigint;
    }[]
  >(Prisma.sql`
    SELECT coalesce(sum("currentCount"), 0)::bigint AS "totalViews",
      coalesce(sum("previousCount"), 0)::bigint AS "totalViewsPrevious",
      count(*) FILTER (WHERE "currentCount" > 0) AS "uniqueVisitors",
      count(*) FILTER (WHERE "previousCount" > 0) AS "uniqueVisitorsPrevious"
    FROM (
      SELECT count(*) FILTER (WHERE ${within(current)}) AS "currentCount",
        count(*) FILTER (WHERE ${within(previous)}) AS "previousCount"
      FROM ${analyticsTable}
      WHERE "sourceType" = ${sourceType} AND "sourceId" = ${sourceId}
        AND ${within(combinedRange(current, previous))}
      GROUP BY "country", "device", "browser"
    ) visitor_groups
  `);
  return {
    totalViews: Number(row.totalViews),
    totalViewsPrevious: Number(row.totalViewsPrevious),
    uniqueVisitors: Number(row.uniqueVisitors),
    uniqueVisitorsPrevious: Number(row.uniqueVisitorsPrevious),
  };
}

export function getPeriodRange(
  period: Period,
  customRange?: PeriodRange,
): {
  current: PeriodRange;
  previous: PeriodRange;
} {
  const now = new Date();

  let days: number;
  switch (period) {
    case "today":
      days = 1;
      break;
    case "7d":
      days = 7;
      break;
    case "30d":
      days = 30;
      break;
    case "90d":
      days = 90;
      break;
    case "custom":
      if (customRange) {
        const diff = Math.ceil(
          (customRange.end.getTime() - customRange.start.getTime()) /
            (1000 * 60 * 60 * 24),
        );
        return {
          current: customRange,
          previous: {
            start: subDays(customRange.start, diff),
            end: subDays(customRange.end, diff),
          },
        };
      }
      days = 7;
      break;
    default:
      days = 7;
  }

  const currentStart = startOfDay(subDays(now, days));
  const currentEnd = endOfDay(now);
  const previousStart = startOfDay(subDays(currentStart, days));
  const previousEnd = endOfDay(subDays(currentEnd, days));

  return {
    current: { start: currentStart, end: currentEnd },
    previous: { start: previousStart, end: previousEnd },
  };
}

export async function getDeviceBreakdown(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<DeviceData[]> {
  const { current } = getPeriodRange(period);

  const devices = await db.analyticsEvent.groupBy({
    by: ["device"],
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
    },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
  });

  const total = devices.reduce((sum, d) => sum + d._count.id, 0);

  return devices.map((d) => ({
    device: d.device || "unknown",
    count: d._count.id,
    percentage: total > 0 ? Math.round((d._count.id / total) * 1000) / 10 : 0,
  }));
}

export async function getCountryBreakdown(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<CountryData[]> {
  const { current } = getPeriodRange(period);

  const countries = await db.analyticsEvent.groupBy({
    by: ["country"],
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
      country: { not: null },
    },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
    take: 10,
  });

  const total = countries.reduce((sum, c) => sum + c._count.id, 0);

  return countries.map((c) => ({
    country: c.country || "unknown",
    countryName: c.country || "Desconhecido",
    count: c._count.id,
    percentage: total > 0 ? Math.round((c._count.id / total) * 1000) / 10 : 0,
  }));
}

export async function getRegionBreakdown(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<LocationData[]> {
  const { current } = getPeriodRange(period);

  const regions = await db.analyticsEvent.groupBy({
    by: ["region", "country"],
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
      region: { not: null },
    },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
    take: 50,
  });

  const total = regions.reduce((sum, r) => sum + r._count.id, 0);

  return regions.map((r) => ({
    name: r.region || "Desconhecido",
    parentName: r.country || undefined,
    count: r._count.id,
    percentage: total > 0 ? Math.round((r._count.id / total) * 1000) / 10 : 0,
  }));
}

export async function getCityBreakdown(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<LocationData[]> {
  const { current } = getPeriodRange(period);

  const cities = await db.analyticsEvent.groupBy({
    by: ["city", "region"],
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
      city: { not: null },
    },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
  });

  // Merge historical encoded names with newly decoded events before ranking.
  return summarizeCities(cities);
}

export async function getReferrers(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<ReferrerData[]> {
  const { current } = getPeriodRange(period);

  const referrers = await db.analyticsEvent.groupBy({
    by: ["referrer"],
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
    },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
    take: 10,
  });

  const total = referrers.reduce((sum, r) => sum + r._count.id, 0);

  return referrers.map((r) => ({
    referrer: r.referrer || "Direto",
    count: r._count.id,
    percentage: total > 0 ? Math.round((r._count.id / total) * 1000) / 10 : 0,
  }));
}

export async function getTimeSeries(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<TimeSeriesData[]> {
  const { current, previous } = getPeriodRange(period);

  // Prisma DateTime is stored as a UTC timestamp without time zone. Bucket in
  // the server's local zone, as date-fns did, including DST transitions.
  const buckets = await db.$queryRaw<
    {
      day: string;
      currentCount: bigint;
      previousCount: bigint;
    }[]
  >(Prisma.sql`
    SELECT to_char(day, 'YYYY-MM-DD') AS day, "currentCount", "previousCount"
    FROM (
      SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${serverTimezone()})::date AS day,
        count(*) FILTER (WHERE ${within(current)}) AS "currentCount",
        count(*) FILTER (WHERE ${within(previous)}) AS "previousCount"
      FROM ${analyticsTable}
      WHERE "sourceType" = ${sourceType} AND "sourceId" = ${sourceId}
        AND ${within(combinedRange(current, previous))}
      GROUP BY 1
    ) daily
  `);

  const days = eachDayOfInterval({ start: current.start, end: current.end });
  const previousDays = eachDayOfInterval({
    start: previous.start,
    end: previous.end,
  });

  const currentCounts = new Map<string, number>();
  const previousCounts = new Map<string, number>();
  for (const bucket of buckets) {
    currentCounts.set(bucket.day, Number(bucket.currentCount));
    previousCounts.set(bucket.day, Number(bucket.previousCount));
  }

  return days.map((day, index) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const prevDay = previousDays[index];
    const prevDateStr = prevDay ? format(prevDay, "yyyy-MM-dd") : "";

    return {
      date: dateStr,
      count: currentCounts.get(dateStr) || 0,
      previousCount: prevDateStr ? previousCounts.get(prevDateStr) || 0 : 0,
    };
  });
}

export async function getCount(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<number> {
  const { current } = getPeriodRange(period);

  return db.analyticsEvent.count({
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
    },
  });
}

export async function getUniqueVisitors(
  sourceType: string,
  sourceId: string,
  period: Period,
): Promise<number> {
  const { current } = getPeriodRange(period);

  const groups = await db.analyticsEvent.groupBy({
    by: ["country", "device", "browser"],
    where: {
      sourceType,
      sourceId,
      createdAt: { gte: current.start, lte: current.end },
    },
  });

  return groups.length;
}
