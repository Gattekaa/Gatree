import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const results = join(
  root,
  "reports/load",
  new Date().toISOString().replace(/[:.]/g, "-") + "-production",
);
await mkdir(results, { recursive: true });
console.log(
  "Production smoke: 2 HTTP requests/s for 30s, anonymous landing/static/auth guard only.",
);
try {
  const { stdout } = await promisify(execFile)(
    "docker",
    [
      "run",
      "--rm",
      "-e",
      "BASE_URL=https://gatree.vercel.app",
      "-e",
      "PROFILE=production-smoke",
      "-e",
      "K6_NO_USAGE_REPORT=true",
      "-e",
      "K6_WEB_DASHBOARD=true",
      "-e",
      "K6_WEB_DASHBOARD_PORT=-1",
      "-e",
      "K6_WEB_DASHBOARD_EXPORT=/results/production-smoke-report.html",
      "-v",
      `${join(root, "tests/load")}:/scripts:ro`,
      "-v",
      `${results}:/results`,
      "grafana/k6:1.5.0",
      "run",
      "--quiet",
      "/scripts/workload.js",
    ],
    { cwd: root, maxBuffer: 4 * 1024 * 1024 },
  );
  console.log(stdout);
  await writeFile(join(results, "production-smoke.log"), stdout + "\n");
} catch (error) {
  const output = String(error.stdout || "") + "\n" + String(error.stderr || "");
  console.log(output);
  await writeFile(join(results, "production-smoke.log"), output);
  process.exitCode = typeof error.code === "number" ? error.code : 1;
}
console.log(`Results: ${results}`);
