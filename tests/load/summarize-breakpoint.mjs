import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const quantile = (values, p) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.ceil(sorted.length * p) - 1] : null;
};
const maximum = (values) => (values.length ? Math.max(...values) : null);
const mean = (values) =>
  values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;
async function lines(path) {
  try {
    return (await readFile(path, "utf8"))
      .trim()
      .split("\n")
      .filter(Boolean)
      .map(JSON.parse);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}
export async function summarizeBreakpoint(directory) {
  const stages = JSON.parse(
    await readFile(join(directory, "breakpoint-index.json"), "utf8"),
  );
  const nodes = await lines(join(directory, "node-samples.jsonl")),
    db = await lines(join(directory, "database-samples.jsonl")),
    docker = await lines(join(directory, "docker-samples.jsonl"));
  const output = [];
  for (const stage of stages) {
    const summary = JSON.parse(
      await readFile(join(directory, stage.label + "-summary.json"), "utf8"),
    );
    const nodeRows = nodes.filter((row) => row.stage === stage.label);
    const dbRows = db.filter((row) => row.stage === stage.label);
    const containers = docker
      .filter((row) => row.stage === stage.label)
      .flatMap((row) => row.containers);
    const cpu = (name) =>
      containers
        .filter((row) => row.Name.includes(name))
        .map((row) => parseFloat(row.CPUPerc));
    const endpoints = Object.fromEntries(
      Object.keys(summary.endpointBudgetsMs).map((endpoint) => [
        endpoint,
        {
          requests:
            summary.metrics[`http_reqs{endpoint:${endpoint},phase:traffic}`]
              ?.values.count || 0,
          ...summary.metrics[
            `http_req_duration{endpoint:${endpoint},phase:traffic}`
          ]?.values,
        },
      ]),
    );
    const sql = JSON.parse(
      await readFile(join(directory, stage.label + "-sql.json"), "utf8"),
    );
    output.push({
      ...stage,
      endpoints,
      node: {
        samples: nodeRows.length,
        cpuMean: mean(nodeRows.map((row) => row.cpuPercent)),
        cpuP95: quantile(
          nodeRows.map((row) => row.cpuPercent),
          0.95,
        ),
        eluMean: mean(nodeRows.map((row) => row.eventLoopUtilization)),
        eluP95: quantile(
          nodeRows.map((row) => row.eventLoopUtilization),
          0.95,
        ),
        delayP95Ms: quantile(
          nodeRows.map((row) => row.eventLoopDelayP95Ms),
          0.95,
        ),
        delayMaxMs: maximum(nodeRows.map((row) => row.eventLoopDelayMaxMs)),
        rssMaxMiB: maximum(nodeRows.map((row) => row.rssMiB)),
      },
      database: {
        samples: dbRows.length,
        maxConnections: maximum(dbRows.map((row) => row.connections)),
        meanActive: mean(dbRows.map((row) => row.active)),
        maxActive: maximum(dbRows.map((row) => row.active)),
        maxLockWaits: maximum(dbRows.map((row) => row.lock_waits)),
        maxIOWaits: maximum(dbRows.map((row) => row.io_waits)),
        cpuP95: quantile(cpu("-db-"), 0.95),
      },
      generator: {
        cpuP95: quantile(cpu("-run-"), 0.95),
        cpuMax: maximum(cpu("-run-")),
      },
      sql,
    });
  }
  await writeFile(
    join(directory, "breakpoint-analysis.json"),
    JSON.stringify(output, null, 2) + "\n",
  );
  return output;
}
if (resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const rows = await summarizeBreakpoint(resolve(process.argv[2]));
  console.log(
    JSON.stringify(
      rows.map(
        ({
          label,
          rate,
          healthy,
          maxP95Ms,
          errorRate,
          dropped,
          node,
          database,
          generator,
        }) => ({
          label,
          rate,
          healthy,
          maxP95Ms,
          errorRate,
          dropped,
          node,
          database,
          generator,
        }),
      ),
      null,
      2,
    ),
  );
}
