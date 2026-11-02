import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export async function verifyLocalResults(directory) {
  const summaries = await Promise.all(
    ["smoke", "load"].map(async (profile) =>
      JSON.parse(
        await readFile(join(directory, `${profile}-summary.json`), "utf8"),
      ),
    ),
  );
  const counts = JSON.parse(
    await readFile(join(directory, "database-check.json"), "utf8"),
  );
  const trafficCount = (endpoint) =>
    summaries.reduce(
      (total, summary) =>
        total +
        summary.metrics[`http_reqs{endpoint:${endpoint},phase:traffic}`].values
          .count,
      0,
    );
  // Each profile's preflight sends one tree request and one tracked redirect.
  const expectedViews = trafficCount("tree") + summaries.length;
  const expectedClicks = trafficCount("click") + summaries.length;
  for (const summary of summaries) {
    assert.equal(
      summary.metrics.http_req_failed.values.rate,
      0,
      "Unexpected HTTP failures",
    );
    assert.equal(
      summary.metrics.responses_ok.values.rate,
      1,
      "Unexpected response content",
    );
    assert.equal(
      summary.metrics.dropped_iterations.values.count,
      0,
      "Generator dropped planned requests",
    );
    for (const [name, metric] of Object.entries(summary.metrics))
      for (const [threshold, result] of Object.entries(metric.thresholds || {}))
        assert.ok(result.ok, `${name}: ${threshold}`);
  }
  assert.equal(counts.newViews, expectedViews, "A tree-view event was lost");
  assert.equal(counts.newClicks, expectedClicks, "A click event was lost");
  assert.equal(
    counts.totalEvents,
    counts.seededEvents + expectedViews + expectedClicks,
    "Unexpected event total",
  );
  const log = await readFile(join(directory, "server.log"), "utf8");
  const errors = log
    .split("\n")
    .filter((line) => /\b(error|failed)\b/i.test(line));
  assert.equal(
    errors.length,
    0,
    "Server reported errors despite successful HTTP responses",
  );
  const verification = {
    passed: true,
    expectedViews,
    actualViews: counts.newViews,
    expectedClicks,
    actualClicks: counts.newClicks,
    totalEvents: counts.totalEvents,
    serverErrorLines: errors.length,
  };
  await writeFile(
    join(directory, "verification.json"),
    JSON.stringify(verification, null, 2) + "\n",
  );
  return verification;
}
if (resolve(process.argv[1] || "") === fileURLToPath(import.meta.url))
  console.log(
    JSON.stringify(await verifyLocalResults(resolve(process.argv[2])), null, 2),
  );
