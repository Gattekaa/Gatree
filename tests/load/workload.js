import http from "k6/http";
import exec from "k6/execution";
import { check } from "k6";
import { Rate, Counter } from "k6/metrics";

const base = (__ENV.BASE_URL || "http://host.docker.internal:3204").replace(
  /\/$/,
  "",
);
const profile = __ENV.PROFILE || "smoke";
const local =
  /^http:\/\/(?:localhost|127\.0\.0\.1|host\.docker\.internal):\d+$/.test(base);
if (!["smoke", "load", "breakpoint"].includes(profile))
  throw Error("Unknown PROFILE");
if (!local)
  throw Error("Load tests are restricted to the isolated local fixture");
const fixture = JSON.parse(__ENV.FIXTURE_JSON || "null");
if (
  !fixture?.slugs?.length ||
  !fixture?.linkIds?.length ||
  !__ENV.SESSION_COOKIE
)
  throw Error("Use npm run load:local to create an isolated fixture");
const group = __ENV.ROUTE_GROUP || "mixed";
if (!["mixed", "render", "api"].includes(group))
  throw Error("Unknown ROUTE_GROUP");
const rate = Number(__ENV.TARGET_RATE || 100);
if (!Number.isInteger(rate) || rate < 1 || rate > 2000)
  throw Error("TARGET_RATE must be 1..2000");
const label = __ENV.RUN_LABEL || profile;
if (!/^[a-z0-9-]+$/.test(label)) throw Error("Invalid RUN_LABEL");
const sessionCookies = __ENV.SESSION_COOKIES_JSON
  ? JSON.parse(__ENV.SESSION_COOKIES_JSON)
  : [__ENV.SESSION_COOKIE];
if (
  !Array.isArray(sessionCookies) ||
  !sessionCookies.length ||
  sessionCookies.length > 100
)
  throw Error("Invalid local session pool");
const responsesOK = new Rate("responses_ok");
const expectedEvents = new Counter("expected_events");
const endpointBudgets = {
  landing: 800,
  tree: 500,
  click: 300,
  trees_api: 500,
  analytics_overview: 1000,
  analytics_full: 1500,
};
const thresholds = {
  http_req_failed: [
    { threshold: "rate<0.01" },
    { threshold: "rate<0.10", abortOnFail: true, delayAbortEval: "30s" },
  ],
  responses_ok: ["rate>0.99"],
  dropped_iterations: ["count==0"],
};
const activeBudgets = Object.fromEntries(
  Object.entries(endpointBudgets).filter(
    ([endpoint]) =>
      group === "mixed" ||
      (group === "render"
        ? endpoint === "landing"
        : ["trees_api", "analytics_overview", "analytics_full"].includes(
            endpoint,
          )),
  ),
);
for (const [endpoint, p95] of Object.entries(activeBudgets)) {
  thresholds[`http_req_duration{endpoint:${endpoint},phase:traffic}`] = [
    `p(95)<${p95}`,
    "p(99)<2500",
  ];
  thresholds[`http_reqs{endpoint:${endpoint},phase:traffic}`] = ["count>0"];
  thresholds[`responses_ok{endpoint:${endpoint},phase:traffic}`] = [
    "rate>0.99",
  ];
}
for (const slug of fixture.slugs)
  thresholds[`expected_events{event:tree_${slug}}`] = ["count>=0"];
for (const id of fixture.linkIds)
  thresholds[`expected_events{event:click_${id}}`] = ["count>=0"];
export const options = {
  scenarios: {
    traffic:
      profile === "breakpoint"
        ? {
            executor: "constant-arrival-rate",
            rate,
            timeUnit: "1s",
            duration: "45s",
            preAllocatedVUs: Math.min(600, Math.max(100, rate)),
            maxVUs: Math.min(1200, Math.max(200, rate * 2)),
            gracefulStop: "10s",
          }
        : profile === "load"
          ? {
              executor: "ramping-arrival-rate",
              startRate: 1,
              timeUnit: "1s",
              preAllocatedVUs: 30,
              maxVUs: 60,
              stages: [
                { duration: "15s", target: 5 },
                { duration: "20s", target: 10 },
                { duration: "20s", target: 10 },
                { duration: "20s", target: 25 },
                { duration: "30s", target: 25 },
                { duration: "20s", target: 50 },
                { duration: "30s", target: 50 },
                { duration: "15s", target: 0 },
              ],
              gracefulStop: "10s",
            }
          : {
              executor: "constant-arrival-rate",
              rate: 2,
              timeUnit: "1s",
              duration: "20s",
              preAllocatedVUs: 4,
              maxVUs: 8,
              gracefulStop: "10s",
            },
  },
  thresholds,
  maxRedirects: 0,
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  systemTags: ["status", "method", "name", "scenario", "expected_response"],
  userAgent: "Gatree-k6-load-test/1.0",
};

function route(iteration) {
  const index = Math.floor(iteration / 10) % fixture.slugs.length;
  const slug = fixture.slugs[index];
  const slot =
    group === "render"
      ? 0
      : group === "api"
        ? [6, 8, 9][iteration % 3]
        : iteration % 10;
  switch (slot) {
    case 0:
    case 1:
      return {
        endpoint: "landing",
        path: "/",
        status: 200,
        verify: (r) => r.body.includes("Gatree"),
      };
    case 2:
    case 3:
    case 4:
      return {
        endpoint: "tree",
        path: `/${slug}`,
        event: `tree_${slug}`,
        status: 200,
        verify: (r) =>
          r.body.includes("K6 Store") && r.body.includes("data-product-card"),
      };
    case 5:
      return {
        endpoint: "click",
        path: `/api/click/${fixture.linkIds[index]}`,
        event: `click_${fixture.linkIds[index]}`,
        status: 302,
        verify: (r) => r.headers.Location === fixture.destination,
      };
    case 6:
    case 7:
      return {
        endpoint: "trees_api",
        path: "/api/trees",
        status: 200,
        auth: true,
        verify: (r) => r.json("trees").length === fixture.slugs.length,
      };
    case 8:
      return {
        endpoint: "analytics_overview",
        path: `/api/trees/${slug}/analytics?period=7d&metric=overview`,
        status: 200,
        auth: true,
        verify: (r) => typeof r.json("totalViews") === "number",
      };
    default:
      return {
        endpoint: "analytics_full",
        path: `/api/trees/${slug}/analytics?period=7d`,
        status: 200,
        auth: true,
        verify: (r) =>
          typeof r.json("overview.totalViews") === "number" &&
          Array.isArray(r.json("clicksByLink")),
      };
  }
}
function request(target, iteration, phase = "traffic") {
  const headers = { "Accept-Language": "pt-BR" };
  // Keep locale rewrites internal; the Docker transport hostname is not the canonical loopback origin.
  if (__ENV.LOCAL_HOST_HEADER) {
    if (!/^localhost:\d+$/.test(__ENV.LOCAL_HOST_HEADER))
      throw Error("Invalid local host header");
    headers.Host = __ENV.LOCAL_HOST_HEADER;
  }
  if (target.auth)
    headers.Cookie = sessionCookies[iteration % sessionCookies.length];
  // Only the isolated local fixture simulates separate visitors. The SQL rate limiter remains enabled.
  if (local)
    headers["X-Forwarded-For"] =
      `198.18.${Math.floor(iteration / 250) % 250}.${(iteration % 250) + 1}`;
  const response = http.get(base + target.path, {
    headers,
    redirects: 0,
    timeout: "10s",
    tags: { name: target.endpoint, endpoint: target.endpoint, phase },
    responseCallback: http.expectedStatuses(target.status),
  });
  let valid = false;
  try {
    valid = response.status === target.status && target.verify(response);
  } catch {
    /* A malformed 200 response must also fail the check. */
  }
  check(
    response,
    { [`${target.endpoint}: status and content`]: () => valid },
    { endpoint: target.endpoint, phase },
  );
  responsesOK.add(valid, { endpoint: target.endpoint, phase });
  if (valid && target.event) expectedEvents.add(1, { event: target.event });
  return valid;
}
export function setup() {
  // Fail before generating load if the server, fixture or authentication is wrong.
  const cases = [0, 2, 5, 6, 8, 9];
  for (const iteration of cases)
    if (!request(route(iteration), iteration + 90000, "warmup"))
      throw Error("Preflight failed; inspect the local server log");
}
export default function traffic() {
  request(route(exec.scenario.iterationInTest), exec.scenario.iterationInTest);
}
export function handleSummary(data) {
  const report = {
    profile,
    label,
    group,
    targetRate: profile === "breakpoint" ? rate : null,
    baseUrl: base,
    endpointBudgetsMs: activeBudgets,
    generatedAt: new Date().toISOString(),
    ...data,
  };
  const lines = ["\nGatree k6 — " + profile];
  for (const [endpoint] of Object.entries(activeBudgets)) {
    const duration =
      data.metrics[`http_req_duration{endpoint:${endpoint},phase:traffic}`]
        ?.values;
    const count =
      data.metrics[`http_reqs{endpoint:${endpoint},phase:traffic}`]?.values
        .count || 0;
    lines.push(
      `${endpoint}: ${count} requests; p95=${duration?.["p(95)"]?.toFixed(1)}ms; p99=${duration?.["p(99)"]?.toFixed(1)}ms`,
    );
  }
  const failed = Object.entries(data.metrics).flatMap(([metric, value]) =>
    Object.entries(value.thresholds || {})
      .filter(([, threshold]) => !threshold.ok)
      .map(([threshold]) => `${metric}: ${threshold}`),
  );
  lines.push(`Threshold failures: ${failed.length}`, ...failed, "");
  return {
    [`/results/${label}-summary.json`]: JSON.stringify(report, null, 2),
    stdout: lines.join("\n"),
  };
}
