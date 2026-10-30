// Only version metadata is fetched. Executable extension files remain local.
const UPDATE_METADATA_URL =
  "https://gatree.vercel.app/downloads/gatree-capture-version.json";
const UPDATE_CACHE_KEY = "gatree-capture-update";
const UPDATE_INTERVAL = 60 * 60 * 1000;
const UPDATE_RETRY = 5 * 60 * 1000;

export function parseExtensionVersion(value) {
  if (
    typeof value !== "string" ||
    value.length > 23 ||
    !/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,3}$/.test(value)
  )
    return null;
  const parts = value.split(".").map(Number);
  return parts.every((part) => part <= 65535) ? parts : null;
}
export function compareExtensionVersions(a, b) {
  const left = parseExtensionVersion(a),
    right = parseExtensionVersion(b);
  if (!left || !right) return null;
  for (let index = 0; index < 4; index++) {
    const delta = (left[index] || 0) - (right[index] || 0);
    if (delta) return delta > 0 ? 1 : -1;
  }
  return 0;
}
export function createUpdateChecker({
  installedVersion,
  storage,
  fetcher = fetch,
  now = Date.now,
  timeoutMs = 5000,
}) {
  let pending;
  function result(latestVersion, checkedAt, stale = false) {
    const compared = compareExtensionVersions(latestVersion, installedVersion);
    return {
      installedVersion,
      latestVersion: compared === null ? null : latestVersion,
      checkedAt: Number.isFinite(checkedAt) ? checkedAt : null,
      status:
        compared === 1
          ? "update_available"
          : compared !== null && !stale
            ? "up_to_date"
            : "unavailable",
      stale,
    };
  }
  async function store(value) {
    try {
      await storage.set({ [UPDATE_CACHE_KEY]: value });
    } catch {
      /* Version checks must never interrupt capture. */
    }
  }
  async function check(force) {
    let saved;
    try {
      saved = (await storage.get(UPDATE_CACHE_KEY))[UPDATE_CACHE_KEY];
    } catch {
      saved = null;
    }
    const time = now();
    const validTime = (value) =>
      Number.isFinite(value) && value >= 0 && value <= time;
    const validCache =
      saved &&
      parseExtensionVersion(saved.latestVersion) &&
      validTime(saved.checkedAt);
    if (!force && validCache && time - saved.checkedAt < UPDATE_INTERVAL)
      return result(saved.latestVersion, saved.checkedAt);
    if (
      !force &&
      validTime(saved?.lastAttempt) &&
      time - saved.lastAttempt < UPDATE_RETRY
    )
      return result(
        validCache ? saved.latestVersion : null,
        validCache ? saved.checkedAt : null,
        true,
      );
    await store({
      ...(validCache
        ? { latestVersion: saved.latestVersion, checkedAt: saved.checkedAt }
        : {}),
      lastAttempt: time,
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(UPDATE_METADATA_URL, {
        credentials: "omit",
        mode: "cors",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
      });
      if (
        !response.ok ||
        response.redirected ||
        !response.headers.get("content-type")?.includes("application/json") ||
        Number(response.headers.get("content-length") || 0) > 1024
      )
        throw Error("INVALID_METADATA");
      const body = await response.text();
      if (body.length > 1024) throw Error("INVALID_METADATA");
      const metadata = JSON.parse(body);
      if (!parseExtensionVersion(metadata?.version))
        throw Error("INVALID_VERSION");
      const checkedAt = now();
      await store({
        latestVersion: metadata.version,
        checkedAt,
        lastAttempt: checkedAt,
      });
      return result(metadata.version, checkedAt);
    } catch {
      return result(
        validCache ? saved.latestVersion : null,
        validCache ? saved.checkedAt : null,
        true,
      );
    } finally {
      clearTimeout(timeout);
    }
  }
  return function checkForUpdates(force = false) {
    if (!pending)
      pending = check(force).finally(() => {
        pending = null;
      });
    return pending;
  };
}
