import { readFile, writeFile, appendFile } from "node:fs/promises";
import { join } from "node:path";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const metric = (data, name, key) => data.metrics[name]?.values?.[key] || 0;
export async function runBreakpoint({
  directory,
  k6,
  observer,
  stageFile,
  run,
  dbName,
  k6Name,
  interrupted,
  fixture,
}) {
  const rates = (
    process.env.GATREE_BREAKPOINT_RATES || "100,200,400,800,1200,1600"
  )
    .split(",")
    .map(Number);
  if (
    !rates.length ||
    rates.length > 8 ||
    rates.some(
      (rate, index) =>
        !Number.isInteger(rate) ||
        rate < 25 ||
        rate > 2000 ||
        (index > 0 && rate <= rates[index - 1]),
    )
  )
    throw Error("Invalid ascending breakpoint rates (25..2000)");
  const stages = [];
  let resourcePending = false;
  const timer = setInterval(async () => {
    if (resourcePending) return;
    resourcePending = true;
    try {
      const stage = JSON.parse(await readFile(stageFile, "utf8")).label;
      const output = await run("docker", [
        "stats",
        "--no-stream",
        "--format",
        "{{json .}}",
        dbName,
        k6Name,
      ]);
      await appendFile(
        join(directory, "docker-samples.jsonl"),
        JSON.stringify({
          at: new Date().toISOString(),
          stage,
          containers: output
            .split("\n")
            .filter(Boolean)
            .map((line) => JSON.parse(line)),
        }) + "\n",
      );
    } catch {
      /* k6 containers are replaced between stages. */
    } finally {
      resourcePending = false;
    }
  }, 5000);
  timer.unref();
  async function step(label, rate, group = "mixed") {
    if (interrupted()) throw Error("Interrupted");
    await writeFile(stageFile, JSON.stringify({ label: "cooldown" }));
    await pause(8000);
    await observer.prepareStage();
    await writeFile(stageFile, JSON.stringify({ label }));
    const startedAt = new Date().toISOString();
    const exitCode = await k6("breakpoint", { label, rate, group });
    await pause(1500);
    await observer.snapshot(label);
    let counts = await observer.counts();
    const summary = JSON.parse(
      await readFile(join(directory, label + "-summary.json"), "utf8"),
    );
    const p95 = Math.max(
      ...Object.keys(summary.endpointBudgetsMs).map((endpoint) =>
        metric(
          summary,
          `http_req_duration{endpoint:${endpoint},phase:traffic}`,
          "p(95)",
        ),
      ),
    );
    const dropped = metric(summary, "dropped_iterations", "count"),
      iterations = metric(summary, "iterations", "count");
    const failedThresholds = Object.entries(summary.metrics).flatMap(
      ([name, value]) =>
        Object.entries(value.thresholds || {})
          .filter(([, result]) => !result.ok)
          .map(([threshold]) => `${name}: ${threshold}`),
    );
    const expected = fixture.slugs.flatMap((slug, index) => [
      {
        type: "tree_view",
        id: fixture.treeIds[index],
        count: metric(summary, `expected_events{event:tree_${slug}}`, "count"),
      },
      {
        type: "link_click",
        id: fixture.linkIds[index],
        count: metric(
          summary,
          `expected_events{event:click_${fixture.linkIds[index]}}`,
          "count",
        ),
      },
    ]);
    const audit = () => {
      const actual = new Map(
        (counts.by_source || []).map((row) => [
          row.type + ":" + row.id,
          row.count,
        ]),
      );
      const comparisons = expected.map((row) => ({
        ...row,
        stored: actual.get(row.type + ":" + row.id) || 0,
      }));
      const expectedKeys = new Set(
        expected.map((row) => row.type + ":" + row.id),
      );
      const unexpected = (counts.by_source || []).filter(
        (row) => !expectedKeys.has(row.type + ":" + row.id),
      );
      return {
        unexpected,
        noMissing: comparisons.every((row) => row.stored >= row.count),
        exact:
          unexpected.length === 0 &&
          comparisons.every((row) => row.stored === row.count),
        comparisons,
      };
    };
    for (let retry = 0; retry < 20 && !audit().noMissing; retry++) {
      await pause(500);
      counts = await observer.counts();
    }
    const eventAudit = audit();
    const result = {
      label,
      rate,
      group,
      startedAt,
      endedAt: new Date().toISOString(),
      exitCode,
      iterations,
      dropped,
      errorRate: metric(summary, "http_req_failed", "rate"),
      maxP95Ms: p95,
      failedThresholds,
      counts,
      eventAudit,
      healthy:
        exitCode === 0 && failedThresholds.length === 0 && eventAudit.exact,
    };
    result.saturated =
      result.errorRate > 0.01 ||
      dropped / Math.max(1, iterations + dropped) > 0.01 ||
      p95 > 3000;
    stages.push(result);
    await writeFile(
      join(directory, "breakpoint-index.json"),
      JSON.stringify(stages, null, 2) + "\n",
    );
    console.log(
      `STAGE ${label}: target=${rate}/s completed=${iterations} dropped=${dropped} errors=${(result.errorRate * 100).toFixed(2)}% worst_p95=${p95.toFixed(1)}ms healthy=${result.healthy}`,
    );
    return result;
  }
  try {
    let firstBad, lastGood, saturation;
    for (const rate of rates) {
      const result = await step("mixed-" + rate, rate);
      if (result.healthy && !firstBad) lastGood = result;
      if (!result.healthy && !firstBad) firstBad = result;
      if (result.saturated) {
        saturation = result;
        break;
      }
    }
    if (firstBad && process.env.GATREE_BREAKPOINT_DIAGNOSTICS !== "0") {
      // Narrow the first observed SLO boundary, then check repeatability and recovery.
      const lower = lastGood?.rate || 50;
      const midpoint = Math.round((lower + firstBad.rate) / 2);
      if (midpoint > lower && midpoint < firstBad.rate)
        await step("mixed-refine-" + midpoint, midpoint);
      await step("mixed-confirm-" + firstBad.rate, firstBad.rate);
      const diagnosticRate = saturation?.rate || firstBad.rate;
      await step("render-" + diagnosticRate, diagnosticRate, "render");
      await step("api-" + diagnosticRate, diagnosticRate, "api");
    }
    const recovery = await step("mixed-recovery-50", 50);
    if (!recovery.healthy) throw Error("The 50/s recovery stage did not pass");
    if (!firstBad)
      console.log(
        "No breakpoint found at the tested ceiling; do not infer a higher capacity.",
      );
    return stages;
  } finally {
    clearInterval(timer);
    while (resourcePending) await pause(50);
    await writeFile(stageFile, JSON.stringify({ label: "finished" }));
  }
}
