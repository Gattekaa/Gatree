import { runBreakpoint } from "./breakpoint.mjs";
import { monitorDatabase } from "./monitor-database.mjs";
import { verifyLocalResults } from "./verify-local.mjs";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  rm,
  open,
} from "node:fs/promises";
import { tmpdir, cpus, totalmem, platform, arch } from "node:os";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import net from "node:net";
const execute = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const breakpoint = process.argv.includes("--breakpoint");
const parity = process.argv.includes("--analytics-parity");
const dtoRegression = process.argv.includes("--dto-regression");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const results = join(root, "reports/load", stamp);
const scratch = await mkdtemp(join(tmpdir(), "gatree-k6-"));
const dbName = `gatree-k6-db-${process.pid}`;
const k6Name = `gatree-k6-run-${process.pid}`;
const image = "grafana/k6:1.5.0";
let server,
  logFile,
  dbStarted = false,
  interrupted = false,
  observer;
const stageFile = join(scratch, "stage.json");
await writeFile(stageFile, JSON.stringify({ label: "idle" }));
const run = async (command, args, options = {}) =>
  (
    await execute(command, args, {
      cwd: root,
      maxBuffer: 8 * 1024 * 1024,
      ...options,
    })
  ).stdout.trim();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) =>
    socket.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    interrupted = true;
    void run("docker", ["stop", "-t", "1", k6Name]).catch(() => {});
    if (server)
      try {
        process.kill(-server.pid, "SIGTERM");
      } catch {
        /* Already stopped. */
      }
  });
async function k6(profile, fixture, port, config = {}) {
  const label = config.label || profile;
  const envFile = join(scratch, "k6.env");
  await writeFile(
    envFile,
    [
      `BASE_URL=http://host.docker.internal:${port}`,
      `PROFILE=${profile}`,
      `LOCAL_HOST_HEADER=localhost:${port}`,
      `FIXTURE_JSON=${JSON.stringify({ slugs: fixture.slugs, linkIds: fixture.linkIds, destination: fixture.destination })}`,
      `SESSION_COOKIE=${fixture.sessionCookie}`,
      `SESSION_COOKIES_JSON=${JSON.stringify(fixture.sessionCookies || [fixture.sessionCookie])}`,
      `RUN_LABEL=${label}`,
      `TARGET_RATE=${config.rate || 100}`,
      `ROUTE_GROUP=${config.group || "mixed"}`,
      "K6_NO_USAGE_REPORT=true",
      "K6_WEB_DASHBOARD=true",
      "K6_WEB_DASHBOARD_PORT=-1",
      `K6_WEB_DASHBOARD_EXPORT=/results/${label}-report.html`,
    ].join("\n") + "\n",
    { mode: 0o600 },
  );
  console.log(`Running ${label}; report directory: ${results}`);
  try {
    const output = await run("docker", [
      "run",
      "--rm",
      "--name",
      k6Name,
      "--env-file",
      envFile,
      "-v",
      `${join(root, "tests/load")}:/scripts:ro`,
      "-v",
      `${results}:/results`,
      image,
      "run",
      "--quiet",
      "--log-output",
      `file=/results/${label}-diagnostics.log`,
      "/scripts/workload.js",
    ]);
    console.log(output);
    await writeFile(join(results, `${label}.log`), output + "\n");
    return 0;
  } catch (error) {
    const output =
      String(error.stdout || "") + "\n" + String(error.stderr || "");
    await writeFile(join(results, `${label}.log`), output);
    console.log(output);
    return typeof error.code === "number" ? error.code : 1;
  }
}
try {
  await mkdir(results, { recursive: true });
  await run("docker", ["info", "--format", "{{.ServerVersion}}"]);
  console.log("Starting isolated PostgreSQL 17 (empty, disposable database).");
  await run("docker", [
    "run",
    "--rm",
    "-d",
    "--name",
    dbName,
    "--label",
    "gatree.test=k6",
    "-e",
    "POSTGRES_PASSWORD=local-k6-only",
    "-e",
    "POSTGRES_DB=gatree_k6",
    "-p",
    "127.0.0.1::5432",
    "postgres:17-alpine",
    ...(breakpoint
      ? ["-c", "shared_preload_libraries=pg_stat_statements"]
      : []),
  ]);
  dbStarted = true;
  for (let attempt = 0; ; attempt++) {
    try {
      await run("docker", ["exec", dbName, "pg_isready", "-U", "postgres"]);
      break;
    } catch {
      if (attempt >= 30) throw Error("PostgreSQL did not start");
      await pause(300);
    }
  }
  const dbPort = (await run("docker", ["port", dbName, "5432/tcp"]))
    .split(":")
    .at(-1);
  const port = await freePort();
  const appUrl = `http://localhost:${port}`;
  const adminUrl = `postgresql://postgres:local-k6-only@127.0.0.1:${dbPort}/gatree_k6?schema=gatree_v2`;
  const runtimeUrl = `postgresql://gatree_runtime:local-runtime-only@127.0.0.1:${dbPort}/gatree_k6?schema=gatree_v2&application_name=gatree_k6_app`;
  const env = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: runtimeUrl,
    GATREE_DATABASE_URL: runtimeUrl,
    GATREE_MIGRATION_DATABASE_URL: adminUrl,
    AUTH_SECRET: randomBytes(32).toString("hex"),
    NEXTAUTH_SECRET: "",
    AUTH_URL: appUrl,
    NEXTAUTH_URL: appUrl,
    NEXT_PUBLIC_APP_URL: appUrl,
    GATREE_ALLOWED_HOSTS: "localhost,127.0.0.1,host.docker.internal",
    GOOGLE_ANALYTICS_ID: "",
    GOOGLE_SITE_VERIFICATION: "",
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    GITHUB_CLIENT_ID: "",
    GITHUB_CLIENT_SECRET: "",
    NEXT_TELEMETRY_DISABLED: "1",
    GATREE_K6_FIXTURE_ONLY: "1",
    GATREE_K6_SESSION_COUNT: breakpoint ? "100" : "1",
    GATREE_K6_NODE_METRICS: breakpoint
      ? join(results, "node-samples.jsonl")
      : "",
    GATREE_K6_STAGE_FILE: stageFile,
  };
  console.log(
    "Creating the schema and runtime grants used by the application.",
  );
  await run(
    process.execPath,
    ["node_modules/prisma/build/index.js", "db", "push"],
    { env },
  );
  await run("docker", [
    "exec",
    dbName,
    "psql",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "postgres",
    "-d",
    "gatree_k6",
    "-c",
    "CREATE ROLE gatree_runtime LOGIN PASSWORD 'local-runtime-only';",
  ]);
  const sql =
    (await readFile(join(root, "database/runtime-grants.sql"), "utf8")) +
    "\n" +
    (await readFile(join(root, "database/security.sql"), "utf8"));
  const sqlPath = join(scratch, "security.sql");
  await writeFile(sqlPath, sql);
  await run("docker", ["cp", sqlPath, `${dbName}:/tmp/security.sql`]);
  await run("docker", [
    "exec",
    dbName,
    "psql",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "postgres",
    "-d",
    "gatree_k6",
    "-f",
    "/tmp/security.sql",
  ]);
  if (breakpoint)
    await run("docker", [
      "exec",
      dbName,
      "psql",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "gatree_k6",
      "-c",
      "CREATE EXTENSION pg_stat_statements;",
    ]);
  const fixture = JSON.parse(
    await run(process.execPath, ["tests/load/fixture.mjs"], {
      env: { ...env, DATABASE_URL: adminUrl, GATREE_DATABASE_URL: adminUrl },
    }),
  );
  console.log("Fixture ready: 3 trees, 60 links and 20,000 historical events.");
  if (parity || dtoRegression) {
    console.log(
      dtoRegression
        ? "Checking DTO rejection and ownership on isolated PostgreSQL."
        : "Comparing old and optimized analytics on isolated PostgreSQL.",
    );
    const child = spawn(
      process.execPath,
      [
        dtoRegression
          ? "tests/security/dto-regression.mjs"
          : "tests/load/analytics-parity.mjs",
        results,
      ],
      {
        cwd: root,
        env,
        stdio: "inherit",
      },
    );
    const code = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", resolve);
    });
    if (code !== 0)
      throw Error(
        dtoRegression
          ? "DTO regression checks failed"
          : "Analytics parity comparison failed",
      );
    if (dtoRegression && process.env.GATREE_DTO_BUILD === "1") {
      console.log("Building against the disposable local database.");
      await run(
        process.execPath,
        ["node_modules/next/dist/bin/next", "build"],
        { env },
      );
    }
    console.log("Verification report: " + results);
  } else {
    console.log("Building the app in production mode.");
    await run(
      process.execPath,
      ["node_modules/prisma/build/index.js", "generate"],
      { env },
    );
    await run(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
      env,
    });
    logFile = await open(join(results, "server.log"), "w");
    // Bind to loopback; Docker Desktop reaches this through host.docker.internal.
    server = spawn(
      process.execPath,
      [
        ...(breakpoint
          ? ["--import", join(root, "tests/load/monitor-server.mjs")]
          : []),
        ...(breakpoint && process.env.GATREE_K6_CPU_PROFILE === "1"
          ? [
              "--cpu-prof",
              `--cpu-prof-dir=${results}`,
              "--cpu-prof-name=node.cpuprofile",
            ]
          : []),
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        cwd: root,
        env,
        stdio: ["ignore", logFile.fd, logFile.fd],
        detached: true,
      },
    );
    server.on("error", (error) =>
      console.error("Server failed:", error.message),
    );
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}`, {
          signal: AbortSignal.timeout(2000),
        });
        if (response.status === 200) break;
      } catch {
        /* Wait for next start. */
      }
      if (attempt >= 60 || server.exitCode !== null || interrupted)
        throw Error("Production server did not become ready");
      await pause(300);
    }
    if (breakpoint)
      observer = await monitorDatabase({
        url: adminUrl,
        directory: results,
        stageFile,
      });
    const commit = await run("git", ["rev-parse", "HEAD"]);
    await writeFile(
      join(results, "environment.json"),
      JSON.stringify(
        {
          startedAt: new Date().toISOString(),
          commit,
          node: process.version,
          next: JSON.parse(
            await readFile(
              join(root, "node_modules/next/package.json"),
              "utf8",
            ),
          ).version,
          k6Image: image,
          mode: breakpoint ? "breakpoint" : "baseline",
          sessions: fixture.sessionCookies.length,
          localHostHeader: "localhost:" + port,
          database:
            "PostgreSQL 17; disposable Docker container; gatree_runtime CRUD grants",
          app: "next start; one local process; max 10 connections per Pool",
          host: {
            platform: platform(),
            arch: arch(),
            cpus: cpus().length,
            memoryGiB: Math.round(totalmem() / 1024 ** 3),
          },
          fixture: {
            trees: 3,
            links: 60,
            historicalEvents: fixture.seededEvents,
          },
          notes: [
            "HTTP test, not browser/LCP measurement",
            "No external redirects followed; no production data used",
            "Generator, app and PostgreSQL share the local machine",
            "Smoke preflight excluded from per-endpoint traffic percentiles",
          ],
        },
        null,
        2,
      ),
    );
    const smoke = await k6("smoke", fixture, port);
    if (smoke !== 0 || interrupted) {
      process.exitCode = smoke || 130;
      throw Error("Smoke did not pass; load was not started");
    }
    if (breakpoint) {
      await runBreakpoint({
        directory: results,
        fixture: {
          slugs: fixture.slugs,
          treeIds: fixture.treeIds,
          linkIds: fixture.linkIds,
        },
        k6: (profile, config) => k6(profile, fixture, port, config),
        observer,
        stageFile,
        run,
        dbName,
        k6Name,
        interrupted: () => interrupted,
      });
      console.log("Breakpoint discovery finished. Results: " + results);
    } else {
      const load = await k6("load", fixture, port);
      // Wait for response-after analytics and collect only aggregate counters.
      await pause(1500);
      const counts = await run("docker", [
        "exec",
        dbName,
        "psql",
        "-At",
        "-U",
        "postgres",
        "-d",
        "gatree_k6",
        "-c",
        `SELECT json_build_object('totalEvents',count(*),'seededEvents',20000,'newViews',count(*) FILTER (WHERE referrer IS NULL AND "sourceType"='tree_view'),'newClicks',count(*) FILTER (WHERE referrer IS NULL AND "sourceType"='link_click')) FROM gatree_v2."AnalyticsEvent";`,
      ]);
      await writeFile(join(results, "database-check.json"), counts + "\n");
      if (load === 0) {
        console.log(
          "Checking HTTP results, stored analytics events and server errors.",
        );
        await verifyLocalResults(results);
      }
      process.exitCode = load;
      console.log(`Completed with exit code ${load}. Results: ${results}`);
    }
  }
} catch (error) {
  console.error(error.message);
  if (!process.exitCode) process.exitCode = interrupted ? 130 : 1;
} finally {
  try {
    await observer?.stop();
  } catch (error) {
    console.error("Observer cleanup failed:", error.message);
  }
  if (server)
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      /* Already stopped. */
    }
  await logFile?.close();
  await run("docker", ["rm", "-f", k6Name]).catch(() => {});
  if (dbStarted)
    await run("docker", ["stop", "-t", "2", dbName]).catch((error) =>
      console.error("Container cleanup failed:", error.message),
    );
  await rm(scratch, { recursive: true, force: true });
}
