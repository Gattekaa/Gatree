// Test-only preload: no application routes, credentials or production integration.
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { appendFileSync, readFileSync } from "node:fs";
const output = process.env.GATREE_K6_NODE_METRICS;
if (output) {
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  let previousTime = performance.now(),
    previousCPU = process.cpuUsage(),
    previousELU = performance.eventLoopUtilization();
  const timer = setInterval(() => {
    const now = performance.now(),
      cpu = process.cpuUsage(),
      elu = performance.eventLoopUtilization();
    const elapsed = now - previousTime;
    let stage = "idle";
    try {
      stage = JSON.parse(
        readFileSync(process.env.GATREE_K6_STAGE_FILE, "utf8"),
      ).label;
    } catch {
      /* Stage transition. */
    }
    appendFileSync(
      output,
      JSON.stringify({
        at: new Date().toISOString(),
        stage,
        elapsedMs: elapsed,
        cpuPercent:
          ((cpu.user - previousCPU.user + cpu.system - previousCPU.system) /
            1000 /
            elapsed) *
          100,
        eventLoopUtilization: performance.eventLoopUtilization(elu, previousELU)
          .utilization,
        eventLoopDelayP95Ms: delay.percentile(95) / 1e6,
        eventLoopDelayMaxMs: delay.max / 1e6,
        rssMiB: process.memoryUsage().rss / 1024 ** 2,
      }) + "\n",
    );
    delay.reset();
    previousTime = now;
    previousCPU = cpu;
    previousELU = elu;
  }, 1000);
  timer.unref();
}
