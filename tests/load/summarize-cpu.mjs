// Match CPU samples to the source maps of the exact build being profiled.
// Run before rebuilding .next; inclusive categories overlap.
import { SourceMap } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
const directory = resolve(process.argv[2]);
const profile = JSON.parse(
  await readFile(join(directory, "node.cpuprofile"), "utf8"),
);
const maps = new Map(),
  frames = new Map();
for (const node of profile.nodes) {
  const frame = node.callFrame,
    key = [frame.url, frame.lineNumber, frame.columnNumber].join(":");
  if (frames.has(key)) continue;
  let entry;
  if (
    frame.url.startsWith("file:") &&
    frame.url.includes("/.next/server/chunks/")
  ) {
    const path = fileURLToPath(frame.url) + ".map";
    if (!maps.has(path)) {
      try {
        maps.set(path, new SourceMap(JSON.parse(await readFile(path, "utf8"))));
      } catch {
        maps.set(path, null);
      }
    }
    entry = maps.get(path)?.findEntry(frame.lineNumber, frame.columnNumber);
  }
  frames.set(key, {
    function: frame.functionName,
    compiled: frame.url,
    source: entry?.originalSource || frame.url,
    line: entry ? entry.originalLine + 1 : frame.lineNumber + 1,
    name: entry?.name,
  });
}
const nodes = new Map(profile.nodes.map((n) => [n.id, n])),
  parents = new Map();
for (const n of profile.nodes)
  for (const child of n.children || []) parents.set(child, n.id);
const self = new Map(),
  categories = {
    analytics: 0,
    getTimeSeries: 0,
    getVisitorStats: 0,
    dateFns: 0,
    prisma: 0,
    nextReact: 0,
    gc: 0,
  };
let active = 0;
for (let i = 0; i < profile.samples.length; i++) {
  const id = profile.samples[i],
    weight = profile.timeDeltas[i] || 0;
  if (nodes.get(id).callFrame.functionName === "(idle)") continue;
  active += weight;
  self.set(id, (self.get(id) || 0) + weight);
  const matches = new Set();
  for (let cursor = id; cursor; cursor = parents.get(cursor)) {
    const f = nodes.get(cursor).callFrame;
    const mapped = frames.get([f.url, f.lineNumber, f.columnNumber].join(":"));
    if (mapped.source.includes("/lib/analytics.ts")) {
      matches.add("analytics");
    }
    if (mapped.source.includes("/date-fns/")) matches.add("dateFns");
    if (mapped.source.includes("/@prisma/")) matches.add("prisma");
    if (/\/(next|react|react-dom)\//.test(mapped.source))
      matches.add("nextReact");
    if (f.functionName === "(garbage collector)") matches.add("gc");
  }
  for (const key of matches) categories[key] += weight;
}
const result = {
  activeSeconds: active / 1e6,
  inclusivePercent: Object.fromEntries(
    Object.entries(categories).map(([k, v]) => [k, (100 * v) / active]),
  ),
  topSelf: [...self]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([id, weight]) => {
      const f = nodes.get(id).callFrame;
      return {
        percent: (100 * weight) / active,
        ...frames.get([f.url, f.lineNumber, f.columnNumber].join(":")),
      };
    }),
  notes: [
    "Inclusive categories overlap; do not sum percentages",
    "Entire process including warmup, stages and recovery",
    "Requires source maps from this exact build",
  ],
};
await writeFile(
  join(directory, "cpu-analysis.json"),
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result.inclusivePercent, null, 2));
